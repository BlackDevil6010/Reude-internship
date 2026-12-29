from django.contrib import admin

from .models import (
    Customer,
    Lead,
    Opportunity,
    SalesOrder,
    SalesOrderItem,
    SalesRecord,
    SalesTarget,
)

admin.site.register(Customer)
admin.site.register(Lead)
admin.site.register(Opportunity)
admin.site.register(SalesOrder)
admin.site.register(SalesOrderItem)
admin.site.register(SalesRecord)
admin.site.register(SalesTarget)
