from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Count, F, Q, Sum
from django.db.models.functions import Coalesce, TruncMonth
from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Budget, Expense, FinancialTransaction, Invoice
from apps.departments.csv_import import parse_decimal, process_csv_import
from .permissions import IsFinanceDepartmentMember, IsFinanceManagerOrSuperAdmin
from .serializers import (
    BudgetSerializer,
    ExpensePaySerializer,
    ExpenseRejectSerializer,
    ExpenseSerializer,
    FinancialTransactionSerializer,
    InvoiceSerializer,
    RecordPaymentSerializer,
)
from .services import (
    approve_expense,
    pay_expense,
    record_invoice_payment,
    reject_expense,
)


class BudgetViewSet(viewsets.ModelViewSet):
    """Manage departmental budgets (Finance & Super Admin only)."""

    serializer_class = BudgetSerializer
    permission_classes = [IsAuthenticated, IsFinanceDepartmentMember]

    def get_queryset(self):
        qs = Budget.objects.select_related("department", "created_by").all()
        department = self.request.query_params.get("department")
        fiscal_year = self.request.query_params.get("fiscal_year")
        budget_status = self.request.query_params.get("status")
        if department:
            qs = qs.filter(Q(department_id=department) | Q(department__code=department))
        if fiscal_year:
            qs = qs.filter(fiscal_year=fiscal_year)
        if budget_status:
            qs = qs.filter(status=budget_status)
        return qs

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class InvoiceViewSet(viewsets.ModelViewSet):
    """Manage invoices and record payments (Finance & Super Admin only)."""

    serializer_class = InvoiceSerializer
    permission_classes = [IsAuthenticated, IsFinanceDepartmentMember]

    def get_queryset(self):
        qs = Invoice.objects.select_related("created_by").all()
        inv_status = self.request.query_params.get("status")
        sales_order_id = self.request.query_params.get("sales_order_id")
        search = self.request.query_params.get("search")
        if inv_status:
            qs = qs.filter(status=inv_status)
        if sales_order_id:
            qs = qs.filter(sales_order_id=sales_order_id)
        if search:
            qs = qs.filter(
                Q(invoice_number__icontains=search) | Q(customer_name__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=True, methods=["post"], url_path="send")
    def send_invoice(self, request, pk=None):
        invoice = self.get_object()
        if invoice.status != Invoice.Status.DRAFT:
            return Response(
                {"detail": "Only DRAFT invoices can be marked as SENT."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        invoice.status = Invoice.Status.SENT
        invoice.save(update_fields=["status", "updated_at"])
        return Response(InvoiceSerializer(invoice).data)

    @action(detail=True, methods=["post"], url_path="record-payment")
    def record_payment(self, request, pk=None):
        invoice = self.get_object()
        serializer = RecordPaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            updated_invoice, tx = record_invoice_payment(
                invoice,
                amount=serializer.validated_data["amount"],
                recorded_by=request.user,
                payment_method=serializer.validated_data.get(
                    "payment_method", "BANK_TRANSFER"
                ),
                description=serializer.validated_data.get("description", ""),
                transaction_date=serializer.validated_data.get("transaction_date"),
                request=request,
            )
        except DjangoValidationError as exc:
            return Response(
                {"detail": exc.messages[0] if exc.messages else str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            {
                "invoice": InvoiceSerializer(updated_invoice).data,
                "transaction": FinancialTransactionSerializer(tx).data,
            },
            status=status.HTTP_200_OK,
        )


class FinancialTransactionViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Immutable financial ledger for INCOME & EXPENSE transactions."""

    serializer_class = FinancialTransactionSerializer
    permission_classes = [IsAuthenticated, IsFinanceDepartmentMember]

    def get_queryset(self):
        qs = FinancialTransaction.objects.select_related(
            "recorded_by", "invoice", "expense"
        ).all()
        tx_type = self.request.query_params.get("transaction_type")
        category = self.request.query_params.get("category")
        reference_type = self.request.query_params.get("reference_type")
        date_from = self.request.query_params.get("date_from")
        date_to = self.request.query_params.get("date_to")
        if tx_type:
            qs = qs.filter(transaction_type=tx_type)
        if category:
            qs = qs.filter(category__icontains=category)
        if reference_type:
            qs = qs.filter(reference_type=reference_type)
        if date_from:
            qs = qs.filter(transaction_date__gte=date_from)
        if date_to:
            qs = qs.filter(transaction_date__lte=date_to)
        return qs

    def perform_create(self, serializer):
        serializer.save(recorded_by=self.request.user)

    @action(detail=False, methods=["post"], url_path="import-csv")
    def import_csv(self, request):
        def validate_row(row):
            tx_type = (row.get("transaction_type") or "").upper()
            if tx_type not in ("INCOME", "EXPENSE"):
                raise ValueError("transaction_type must be INCOME or EXPENSE.")
            category = row.get("category", "")
            if not category:
                raise ValueError("category is required.")
            amount = parse_decimal(row.get("amount"), "amount", allow_zero=False)
            ref = row.get("reference_no") or ""
            is_dup = bool(ref and FinancialTransaction.objects.filter(reference_no=ref).exists())
            return (
                {
                    "transaction_type": tx_type,
                    "category": category,
                    "amount": str(amount),
                    "reference_no": ref,
                    "payment_method": row.get("payment_method") or "BANK_TRANSFER",
                    "description": row.get("description", ""),
                },
                ref or None,
                is_dup,
            )

        def create_row(item, user):
            kwargs = {**item, "amount": parse_decimal(item["amount"], "amount", allow_zero=False)}
            if not kwargs.get("reference_no"):
                kwargs.pop("reference_no", None)
            FinancialTransaction.objects.create(recorded_by=user, **kwargs)

        return process_csv_import(
            request,
            required_columns=["transaction_type", "category", "amount"],
            row_validator=validate_row,
            row_creator=create_row,
            resource_type="FinancialTransaction",
            audit_action="FINANCE_TRANSACTIONS_CSV_IMPORTED",
        )


class ExpenseViewSet(viewsets.ModelViewSet):
    """Manage expenses with approve/reject/pay workflow (Finance & Super Admin only)."""

    serializer_class = ExpenseSerializer
    permission_classes = [IsAuthenticated, IsFinanceDepartmentMember]

    def get_queryset(self):
        qs = Expense.objects.select_related(
            "department", "budget", "submitted_by", "approved_by"
        ).all()
        exp_status = self.request.query_params.get("status")
        department = self.request.query_params.get("department")
        category = self.request.query_params.get("category")
        project_id = self.request.query_params.get("project_id")
        if exp_status:
            qs = qs.filter(status=exp_status)
        if department:
            qs = qs.filter(Q(department_id=department) | Q(department__code=department))
        if category:
            qs = qs.filter(category__icontains=category)
        if project_id:
            qs = qs.filter(project_id=project_id)
        return qs

    def perform_create(self, serializer):
        serializer.save(submitted_by=self.request.user)

    @action(
        detail=True,
        methods=["post"],
        permission_classes=[IsAuthenticated, IsFinanceManagerOrSuperAdmin],
    )
    def approve(self, request, pk=None):
        expense = self.get_object()
        try:
            updated = approve_expense(expense, approved_by=request.user, request=request)
        except DjangoValidationError as exc:
            return Response(
                {"detail": exc.messages[0] if exc.messages else str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(ExpenseSerializer(updated).data)

    @action(
        detail=True,
        methods=["post"],
        permission_classes=[IsAuthenticated, IsFinanceManagerOrSuperAdmin],
    )
    def reject(self, request, pk=None):
        expense = self.get_object()
        serializer = ExpenseRejectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            updated = reject_expense(
                expense,
                rejected_by=request.user,
                reason=serializer.validated_data.get("reason", ""),
                request=request,
            )
        except DjangoValidationError as exc:
            return Response(
                {"detail": exc.messages[0] if exc.messages else str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(ExpenseSerializer(updated).data)

    @action(
        detail=True,
        methods=["post"],
        permission_classes=[IsAuthenticated, IsFinanceManagerOrSuperAdmin],
    )
    def pay(self, request, pk=None):
        expense = self.get_object()
        serializer = ExpensePaySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            updated, tx = pay_expense(
                expense,
                paid_by=request.user,
                payment_method=serializer.validated_data.get(
                    "payment_method", "BANK_TRANSFER"
                ),
                transaction_date=serializer.validated_data.get("transaction_date"),
                request=request,
            )
        except DjangoValidationError as exc:
            return Response(
                {"detail": exc.messages[0] if exc.messages else str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            {
                "expense": ExpenseSerializer(updated).data,
                "transaction": FinancialTransactionSerializer(tx).data,
            }
        )


class FinanceDashboardView(APIView):
    """Finance KPIs, cash flow, budget vs actual, and monthly trends."""

    permission_classes = [IsAuthenticated, IsFinanceDepartmentMember]

    def get(self, request):
        today = timezone.localdate()

        tx_agg = FinancialTransaction.objects.aggregate(
            income=Coalesce(
                Sum("amount", filter=Q(transaction_type=FinancialTransaction.TransactionType.INCOME)),
                Decimal("0.00"),
            ),
            expenses=Coalesce(
                Sum("amount", filter=Q(transaction_type=FinancialTransaction.TransactionType.EXPENSE)),
                Decimal("0.00"),
            ),
        )
        total_income = float(tx_agg["income"])
        total_expenses = float(tx_agg["expenses"])
        net_profit = round(total_income - total_expenses, 2)

        outstanding_qs = Invoice.objects.filter(
            status__in=[Invoice.Status.SENT, Invoice.Status.PARTIAL, Invoice.Status.OVERDUE]
        )
        outstanding_agg = outstanding_qs.aggregate(
            count=Count("id"),
            total_billed=Coalesce(Sum("amount"), Decimal("0.00")),
            total_paid=Coalesce(Sum("paid_amount"), Decimal("0.00")),
        )
        outstanding_amount = float(
            outstanding_agg["total_billed"] - outstanding_agg["total_paid"]
        )

        overdue_qs = Invoice.objects.filter(
            Q(status=Invoice.Status.OVERDUE)
            | Q(
                due_date__lt=today,
                status__in=[Invoice.Status.SENT, Invoice.Status.PARTIAL],
            )
        )
        overdue_agg = overdue_qs.aggregate(
            count=Count("id"),
            total_billed=Coalesce(Sum("amount"), Decimal("0.00")),
            total_paid=Coalesce(Sum("paid_amount"), Decimal("0.00")),
        )
        overdue_amount = float(
            overdue_agg["total_billed"] - overdue_agg["total_paid"]
        )

        budgets = Budget.objects.select_related("department").all()
        budget_vs_actual = [
            {
                "id": str(b.id),
                "department_id": str(b.department_id),
                "department_name": b.department.name,
                "department_code": b.department.code,
                "fiscal_year": b.fiscal_year,
                "name": b.name or b.department.name,
                "allocated_amount": float(b.allocated_amount),
                "spent_amount": float(b.spent_amount),
                "remaining_amount": float(b.remaining_amount),
                "utilization_pct": b.utilization_pct,
                "status": b.status,
            }
            for b in budgets
        ]

        monthly_qs = (
            FinancialTransaction.objects.annotate(month=TruncMonth("transaction_date"))
            .values("month")
            .annotate(
                income=Coalesce(
                    Sum(
                        "amount",
                        filter=Q(transaction_type=FinancialTransaction.TransactionType.INCOME),
                    ),
                    Decimal("0.00"),
                ),
                expenses=Coalesce(
                    Sum(
                        "amount",
                        filter=Q(transaction_type=FinancialTransaction.TransactionType.EXPENSE),
                    ),
                    Decimal("0.00"),
                ),
            )
            .order_by("month")
        )
        monthly_trends = [
            {
                "month": row["month"].strftime("%Y-%m") if row["month"] else "",
                "income": float(row["income"]),
                "expenses": float(row["expenses"]),
                "net": round(float(row["income"]) - float(row["expenses"]), 2),
            }
            for row in monthly_qs
        ]

        pending_expenses = Expense.objects.filter(status=Expense.Status.PENDING).aggregate(
            count=Count("id"),
            amount=Coalesce(Sum("amount"), Decimal("0.00")),
        )

        return Response(
            {
                "total_income": round(total_income, 2),
                "total_expenses": round(total_expenses, 2),
                "net_profit": net_profit,
                "cash_flow": {
                    "inflows": round(total_income, 2),
                    "outflows": round(total_expenses, 2),
                    "net": net_profit,
                },
                "outstanding_invoices": {
                    "count": outstanding_agg["count"],
                    "amount": round(outstanding_amount, 2),
                },
                "overdue_payments": {
                    "count": overdue_agg["count"],
                    "amount": round(overdue_amount, 2),
                },
                "pending_expenses": {
                    "count": pending_expenses["count"],
                    "amount": float(pending_expenses["amount"]),
                },
                "budget_vs_actual": budget_vs_actual,
                "monthly_trends": monthly_trends,
            }
        )


class FinanceReportsView(APIView):
    """Structured financial reports for Finance & Super Admin."""

    permission_classes = [IsAuthenticated, IsFinanceDepartmentMember]

    def get(self, request):
        report_type = request.query_params.get("type", "summary")
        today = timezone.localdate()

        income_by_category = list(
            FinancialTransaction.objects.filter(
                transaction_type=FinancialTransaction.TransactionType.INCOME
            )
            .values("category")
            .annotate(total=Coalesce(Sum("amount"), Decimal("0.00")), count=Count("id"))
            .order_by("-total")
        )
        expenses_by_category = list(
            FinancialTransaction.objects.filter(
                transaction_type=FinancialTransaction.TransactionType.EXPENSE
            )
            .values("category")
            .annotate(total=Coalesce(Sum("amount"), Decimal("0.00")), count=Count("id"))
            .order_by("-total")
        )

        for item in income_by_category + expenses_by_category:
            item["total"] = float(item["total"])

        invoice_aging = {
            "paid": Invoice.objects.filter(status=Invoice.Status.PAID).count(),
            "draft": Invoice.objects.filter(status=Invoice.Status.DRAFT).count(),
            "current_outstanding": Invoice.objects.filter(
                status__in=[Invoice.Status.SENT, Invoice.Status.PARTIAL],
                due_date__gte=today,
            ).count(),
            "overdue": Invoice.objects.filter(
                Q(status=Invoice.Status.OVERDUE)
                | Q(
                    due_date__lt=today,
                    status__in=[Invoice.Status.SENT, Invoice.Status.PARTIAL],
                )
            ).count(),
        }

        expenses_by_status = list(
            Expense.objects.values("status")
            .annotate(count=Count("id"), total=Coalesce(Sum("amount"), Decimal("0.00")))
            .order_by("status")
        )
        for item in expenses_by_status:
            item["total"] = float(item["total"])

        budgets = Budget.objects.select_related("department").all()
        budget_summary = [
            {
                "department": b.department.name,
                "fiscal_year": b.fiscal_year,
                "allocated": float(b.allocated_amount),
                "spent": float(b.spent_amount),
                "remaining": float(b.remaining_amount),
                "utilization_pct": b.utilization_pct,
            }
            for b in budgets
        ]

        return Response(
            {
                "report_type": report_type,
                "generated_at": timezone.now().isoformat(),
                "income_by_category": income_by_category,
                "expenses_by_category": expenses_by_category,
                "invoice_aging": invoice_aging,
                "expenses_by_status": expenses_by_status,
                "budget_summary": budget_summary,
            }
        )
