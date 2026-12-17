from django.contrib import admin

from .models import Milestone, Project, ProjectMember, Task, TaskComment


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ("code", "name", "status", "priority", "manager", "deadline", "budget_allocated")
    list_filter = ("status", "priority")
    search_fields = ("code", "name")


@admin.register(ProjectMember)
class ProjectMemberAdmin(admin.ModelAdmin):
    list_display = ("project", "user", "role_in_project", "assigned_at")
    list_filter = ("role_in_project",)


@admin.register(Milestone)
class MilestoneAdmin(admin.ModelAdmin):
    list_display = ("project", "title", "due_date", "is_completed")
    list_filter = ("is_completed",)


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ("title", "project", "assigned_to", "priority", "status", "due_date")
    list_filter = ("status", "priority")
    search_fields = ("title",)


@admin.register(TaskComment)
class TaskCommentAdmin(admin.ModelAdmin):
    list_display = ("task", "author", "created_at")
