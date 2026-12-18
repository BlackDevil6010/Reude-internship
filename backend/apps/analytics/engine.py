from decimal import Decimal

from django.apps import apps
from django.db.models import DecimalField, ExpressionWrapper, F, Sum
from django.db.models.functions import Coalesce, TruncMonth
from django.utils import timezone

from apps.approvals.models import ApprovalRequest

from .models import Recommendation


def _get_model_safe(app_label: str, model_name: str):
    try:
        return apps.get_model(app_label, model_name)
    except LookupError:
        return None


def compute_company_kpis() -> dict:
    """Compute real-time company KPIs across all domain apps safely."""
    FinancialTransaction = _get_model_safe("finance", "FinancialTransaction")
    Invoice = _get_model_safe("finance", "Invoice")
    SalesOrder = _get_model_safe("sales", "SalesOrder")
    Lead = _get_model_safe("sales", "Lead")
    Campaign = _get_model_safe("marketing", "Campaign")
    Project = _get_model_safe("projects", "Project")
    Task = _get_model_safe("projects", "Task")
    Product = _get_model_safe("inventory", "Product")
    StockTransaction = _get_model_safe("inventory", "StockTransaction")

    total_income = Decimal("0.00")
    total_expenses = Decimal("0.00")
    if FinancialTransaction is not None:
        total_income = (
            FinancialTransaction.objects.filter(transaction_type="INCOME").aggregate(
                total=Sum("amount")
            )["total"]
            or Decimal("0.00")
        )
        total_expenses = (
            FinancialTransaction.objects.filter(transaction_type="EXPENSE").aggregate(
                total=Sum("amount")
            )["total"]
            or Decimal("0.00")
        )

    overdue_invoices = 0
    outstanding_amount = Decimal("0.00")
    if Invoice is not None:
        overdue_invoices = Invoice.objects.filter(status="OVERDUE").count()
        unpaid = Invoice.objects.exclude(status="PAID")
        for inv in unpaid:
            outstanding_amount += max(Decimal("0.00"), inv.amount - inv.paid_amount)

    total_orders = SalesOrder.objects.count() if SalesOrder is not None else 0
    confirmed_revenue = Decimal("0.00")
    if SalesOrder is not None:
        confirmed_revenue = (
            SalesOrder.objects.filter(status__in=["CONFIRMED", "FULFILLED"]).aggregate(
                total=Sum("total_amount")
            )["total"]
            or Decimal("0.00")
        )

    total_leads = Lead.objects.count() if Lead is not None else 0
    converted_leads = Lead.objects.filter(status="CONVERTED").count() if Lead is not None else 0
    active_campaigns = Campaign.objects.filter(status="ACTIVE").count() if Campaign is not None else 0

    total_projects = Project.objects.count() if Project is not None else 0
    delayed_projects = Project.objects.filter(status="DELAYED").count() if Project is not None else 0
    active_projects = Project.objects.filter(status="ACTIVE").count() if Project is not None else 0
    completed_projects = Project.objects.filter(status="COMPLETED").count() if Project is not None else 0

    total_tasks = Task.objects.count() if Task is not None else 0
    completed_tasks = Task.objects.filter(status="DONE").count() if Task is not None else 0
    pending_tasks = Task.objects.exclude(status="DONE").count() if Task is not None else 0
    task_completion_rate_pct = (
        round((completed_tasks / total_tasks) * 100, 1) if total_tasks else 0.0
    )

    total_products = Product.objects.count() if Product is not None else 0
    low_stock_products = 0
    out_of_stock_products = 0
    available_stock = 0
    inventory_value = Decimal("0.00")
    if Product is not None:
        low_stock_products = Product.objects.filter(
            quantity_on_hand__lte=F("reserved_quantity") + F("reorder_level")
        ).count()
        out_of_stock_products = Product.objects.filter(
            quantity_on_hand__lte=F("reserved_quantity")
        ).count()
        stock_agg = Product.objects.aggregate(
            total_on_hand=Coalesce(Sum("quantity_on_hand"), Decimal("0.00")),
            total_reserved=Coalesce(Sum("reserved_quantity"), Decimal("0.00")),
            total_value=Coalesce(
                Sum(
                    ExpressionWrapper(
                        F("quantity_on_hand") * F("selling_price"),
                        output_field=DecimalField(max_digits=16, decimal_places=2),
                    )
                ),
                Decimal("0.00"),
            ),
        )
        available_stock = int(
            max(Decimal("0.00"), (stock_agg["total_on_hand"] or Decimal("0.00")) - (stock_agg["total_reserved"] or Decimal("0.00")))
        )
        inventory_value = stock_agg["total_value"] or Decimal("0.00")

    # Monthly Revenue vs Expenses & Profit Trends
    monthly_finance = []
    if FinancialTransaction is not None:
        monthly_rows = (
            FinancialTransaction.objects.annotate(month=TruncMonth("transaction_date"))
            .values("month", "transaction_type")
            .annotate(total=Coalesce(Sum("amount"), Decimal("0.00")))
            .order_by("month")
        )
        by_month = {}
        for row in monthly_rows:
            m_key = row["month"].strftime("%Y-%m") if row["month"] else "Unknown"
            if m_key not in by_month:
                by_month[m_key] = {"month": m_key, "income": 0.0, "expenses": 0.0, "profit": 0.0}
            if row["transaction_type"] == "INCOME":
                by_month[m_key]["income"] += float(row["total"])
            elif row["transaction_type"] == "EXPENSE":
                by_month[m_key]["expenses"] += float(row["total"])
        for entry in by_month.values():
            entry["profit"] = round(entry["income"] - entry["expenses"], 2)
        monthly_finance = list(by_month.values())[-12:]

    # Sales Performance Trends (monthly orders & revenue)
    sales_trends = []
    if SalesOrder is not None:
        sales_rows = (
            SalesOrder.objects.annotate(month=TruncMonth("created_at"))
            .values("month")
            .annotate(
                revenue=Coalesce(Sum("total_amount"), Decimal("0.00")),
            )
            .order_by("month")
        )
        for row in sales_rows:
            m_key = row["month"].strftime("%Y-%m") if row["month"] else "Unknown"
            sales_trends.append(
                {
                    "month": m_key,
                    "revenue": float(row["revenue"]),
                }
            )
        sales_trends = sales_trends[-12:]

    # Inventory Movement (IN vs OUT)
    inventory_movement = []
    if StockTransaction is not None:
        mov_rows = (
            StockTransaction.objects.annotate(month=TruncMonth("created_at"))
            .values("month", "tx_type")
            .annotate(qty=Coalesce(Sum("quantity"), Decimal("0.00")))
            .order_by("month")
        )
        mov_by_month = {}
        for row in mov_rows:
            m_key = row["month"].strftime("%Y-%m") if row["month"] else "Unknown"
            if m_key not in mov_by_month:
                mov_by_month[m_key] = {"month": m_key, "stock_in": 0, "stock_out": 0}
            if row["tx_type"] == "IN":
                mov_by_month[m_key]["stock_in"] += int(row["qty"])
            elif row["tx_type"] == "OUT":
                mov_by_month[m_key]["stock_out"] += int(row["qty"])
        inventory_movement = list(mov_by_month.values())[-12:]

    pending_approvals = ApprovalRequest.objects.filter(
        status=ApprovalRequest.Status.PENDING
    ).count()

    return {
        "finance": {
            "total_income": float(total_income),
            "total_expenses": float(total_expenses),
            "net_profit": float(total_income - total_expenses),
            "overdue_invoices": overdue_invoices,
            "outstanding_amount": float(outstanding_amount),
        },
        "sales_marketing": {
            "total_orders": total_orders,
            "confirmed_revenue": float(confirmed_revenue),
            "total_leads": total_leads,
            "converted_leads": converted_leads,
            "conversion_rate_pct": round((converted_leads / total_leads) * 100, 1)
            if total_leads
            else 0.0,
            "active_campaigns": active_campaigns,
        },
        "projects": {
            "total_projects": total_projects,
            "active_projects": active_projects,
            "completed_projects": completed_projects,
            "delayed_projects": delayed_projects,
            "total_tasks": total_tasks,
            "completed_tasks": completed_tasks,
            "pending_tasks": pending_tasks,
            "task_completion_rate_pct": task_completion_rate_pct,
        },
        "inventory": {
            "total_products": total_products,
            "available_stock": available_stock,
            "low_stock_products": low_stock_products,
            "out_of_stock_products": out_of_stock_products,
            "inventory_value": float(inventory_value),
        },
        "approvals": {
            "pending_approvals": pending_approvals,
        },
        "trends": {
            "monthly_finance": monthly_finance,
            "sales_trends": sales_trends,
            "inventory_movement": inventory_movement,
        },
        "generated_at": timezone.now().isoformat(),
    }


def run_growth_intelligence_engine() -> list[Recommendation]:
    """
    Transparent analytical rule engine that inspects company KPIs and creates
    actionable Recommendations when thresholds are triggered.
    """
    kpis = compute_company_kpis()
    fin = kpis["finance"]
    sales = kpis["sales_marketing"]
    proj = kpis["projects"]
    inv = kpis["inventory"]
    appr = kpis["approvals"]

    rules_triggered = []

    # Rule 1: Expense ratio / Negative margin
    if fin["total_expenses"] > 0 and (
        fin["total_income"] == 0 or fin["total_expenses"] > fin["total_income"] * 0.8
    ):
        priority = (
            Recommendation.Priority.CRITICAL
            if fin["net_profit"] < 0
            else Recommendation.Priority.HIGH
        )
        rules_triggered.append(
            {
                "rule_code": "FIN_HIGH_EXPENSE_RATIO",
                "title": "High Operating Expense Ratio Detected",
                "category": Recommendation.Category.COST_OPTIMIZATION,
                "priority": priority,
                "summary": (
                    f"Expenses (${fin['total_expenses']:,.2f}) exceed 80% of recorded income "
                    f"(${fin['total_income']:,.2f}), leaving net profit at ${fin['net_profit']:,.2f}."
                ),
                "recommended_action": (
                    "Audit discretionary department expenses and enforce stricter approval "
                    "thresholds on non-essential purchase requests."
                ),
                "expected_impact": "Improve net operating margin by 10-15%",
                "supporting_data": fin,
            }
        )

    # Rule 2: Overdue Invoices
    if fin["overdue_invoices"] > 0:
        rules_triggered.append(
            {
                "rule_code": "FIN_OVERDUE_INVOICES",
                "title": f"{fin['overdue_invoices']} Overdue Invoice(s) Require Collection",
                "category": Recommendation.Category.REVENUE_GROWTH,
                "priority": Recommendation.Priority.HIGH,
                "summary": (
                    f"There are {fin['overdue_invoices']} overdue invoices contributing to "
                    f"${fin['outstanding_amount']:,.2f} in uncollected receivables."
                ),
                "recommended_action": (
                    "Trigger Finance follow-up reminders and pause new credit terms for "
                    "delinquent accounts until balances are settled."
                ),
                "expected_impact": f"Recover up to ${fin['outstanding_amount']:,.2f} in cash flow",
                "supporting_data": fin,
            }
        )

    # Rule 3: Low-stock / Out-of-stock risk
    if inv["low_stock_products"] > 0:
        priority = (
            Recommendation.Priority.CRITICAL
            if inv["out_of_stock_products"] > 0
            else Recommendation.Priority.HIGH
        )
        rules_triggered.append(
            {
                "rule_code": "INV_LOW_STOCK_RISK",
                "title": f"{inv['low_stock_products']} Product(s) Below Reorder Level",
                "category": Recommendation.Category.INVENTORY_RISK,
                "priority": priority,
                "summary": (
                    f"{inv['low_stock_products']} products are at or below reorder threshold "
                    f"({inv['out_of_stock_products']} completely out of available stock)."
                ),
                "recommended_action": (
                    "Review Inventory Procurement queue and approve replenishment Purchase "
                    "Requests for high-velocity SKUs to prevent order fulfillment blocks."
                ),
                "expected_impact": "Prevent lost sales orders and stockouts",
                "supporting_data": inv,
            }
        )

    # Rule 4: Delayed Projects
    if proj["delayed_projects"] > 0:
        rules_triggered.append(
            {
                "rule_code": "PROJ_DELAYED_EXECUTION",
                "title": f"{proj['delayed_projects']} Delayed Project(s) Need Intervention",
                "category": Recommendation.Category.PROJECT_RISK,
                "priority": Recommendation.Priority.HIGH,
                "summary": (
                    f"{proj['delayed_projects']} out of {proj['total_projects']} projects are "
                    "currently marked DELAYED."
                ),
                "recommended_action": (
                    "Reallocate overloaded team members and review milestone blockers with "
                    "Project Management leads."
                ),
                "expected_impact": "Restore on-time milestone delivery",
                "supporting_data": proj,
            }
        )

    # Rule 5: Lead Conversion Optimization
    if sales["total_leads"] >= 5 and sales["conversion_rate_pct"] < 20.0:
        rules_triggered.append(
            {
                "rule_code": "SALES_LOW_LEAD_CONVERSION",
                "title": "Lead-to-Customer Conversion Rate Below 20%",
                "category": Recommendation.Category.SALES_MARKETING,
                "priority": Recommendation.Priority.MEDIUM,
                "summary": (
                    f"Current lead conversion is {sales['conversion_rate_pct']}% "
                    f"({sales['converted_leads']}/{sales['total_leads']} leads converted)."
                ),
                "recommended_action": (
                    "Reallocate marketing budget toward highest-converting channels and "
                    "enforce 24-hour sales follow-up SLAs on qualified leads."
                ),
                "expected_impact": "Increase qualified pipeline conversion by 5-10%",
                "supporting_data": sales,
            }
        )

    # Rule 6: Approval Bottleneck
    if appr["pending_approvals"] >= 3:
        rules_triggered.append(
            {
                "rule_code": "OPS_PENDING_APPROVAL_BACKLOG",
                "title": f"{appr['pending_approvals']} Pending Approvals Awaiting Review",
                "category": Recommendation.Category.DEPARTMENT_PERFORMANCE,
                "priority": Recommendation.Priority.MEDIUM,
                "summary": (
                    f"{appr['pending_approvals']} cross-department requests are awaiting "
                    "Finance/Owner approval."
                ),
                "recommended_action": (
                    "Clear pending Purchase Request and Expense approvals in Finance Portal "
                    "to unblock Inventory and Project execution."
                ),
                "expected_impact": "Reduce cross-department turnaround time",
                "supporting_data": appr,
            }
        )

    # Fallback healthy baseline recommendation if no risks triggered
    if not rules_triggered:
        rules_triggered.append(
            {
                "rule_code": "GROWTH_BASELINE_HEALTHY",
                "title": "Operations Healthy — Expand High-Margin Sales Pipeline",
                "category": Recommendation.Category.DEPARTMENT_PERFORMANCE,
                "priority": Recommendation.Priority.LOW,
                "summary": (
                    "No critical financial, inventory, or project bottlenecks detected across "
                    "the unified operating system."
                ),
                "recommended_action": (
                    "Scale top-performing marketing campaigns and set quarterly sales targets "
                    "to accelerate revenue growth."
                ),
                "expected_impact": "Sustained cross-department growth",
                "supporting_data": kpis,
            }
        )

    created_or_updated = []
    for item in rules_triggered:
        existing = Recommendation.objects.filter(
            rule_code=item["rule_code"],
            status__in=[
                Recommendation.Status.NEW,
                Recommendation.Status.REVIEWED,
                Recommendation.Status.IN_PROGRESS,
            ],
        ).first()
        if existing:
            existing.title = item["title"]
            existing.priority = item["priority"]
            existing.summary = item["summary"]
            existing.recommended_action = item["recommended_action"]
            existing.expected_impact = item["expected_impact"]
            existing.supporting_data = item["supporting_data"]
            existing.save()
            created_or_updated.append(existing)
        else:
            rec = Recommendation.objects.create(**item)
            created_or_updated.append(rec)

    return created_or_updated
