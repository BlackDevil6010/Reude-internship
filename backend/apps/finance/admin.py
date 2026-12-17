from django.contrib import admin

from .models import Budget, Expense, FinancialTransaction, Invoice


@admin.register(Budget)
class BudgetAdmin(admin.ModelAdmin):
    list_display = ("department", "fiscal_year", "name", "allocated_amount", "spent_amount", "status")
    list_filter = ("fiscal_year", "status", "department")


@admin.register(Invoice)
class InvoiceAdmin(admin.ModelAdmin):
    list_display = ("invoice_number", "customer_name", "amount", "paid_amount", "due_date", "status")
    list_filter = ("status",)
    search_fields = ("invoice_number", "customer_name")


@admin.register(Expense)
class ExpenseAdmin(admin.ModelAdmin):
    list_display = ("expense_number", "title", "category", "amount", "department", "status")
    list_filter = ("status", "category", "department")
    search_fields = ("expense_number", "title")


@admin.register(FinancialTransaction)
class FinancialTransactionAdmin(admin.ModelAdmin):
    list_display = ("reference_no", "transaction_type", "category", "amount", "transaction_date")
    list_filter = ("transaction_type", "category")
    search_fields = ("reference_no", "description")
