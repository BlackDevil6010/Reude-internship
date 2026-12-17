from django.contrib import admin

from .models import AuditLog


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ("created_at", "action", "actor_email", "status_code", "path")
    list_filter = ("action", "status_code")
    search_fields = ("actor_email", "action", "path")
    readonly_fields = [f.name for f in AuditLog._meta.fields]
