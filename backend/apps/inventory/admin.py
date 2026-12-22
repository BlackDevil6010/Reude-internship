from django.contrib import admin

from .models import DailyStockSnapshot, Product, ProductCategory, StockTransaction

admin.site.register(ProductCategory)
admin.site.register(Product)
admin.site.register(StockTransaction)
admin.site.register(DailyStockSnapshot)
