from django.contrib import admin

from .models import (
    Milestone,
    Project,
    ProjectClientRequest,
    ProjectComment,
    ProjectMember,
    ProjectRequirement,
    ProjectTimeline,
    Task,
    TaskComment,
)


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


@admin.register(ProjectRequirement)
class ProjectRequirementAdmin(admin.ModelAdmin):
    list_display = ("project", "title", "is_completed", "order")
    list_filter = ("is_completed",)


@admin.register(ProjectComment)
class ProjectCommentAdmin(admin.ModelAdmin):
    list_display = ("project", "author", "created_at")


@admin.register(ProjectTimeline)
class ProjectTimelineAdmin(admin.ModelAdmin):
    list_display = ("project", "phase_name", "start_date", "end_date", "status", "progress")
    list_filter = ("status",)


@admin.register(ProjectClientRequest)
class ProjectClientRequestAdmin(admin.ModelAdmin):
    list_display = ("title", "client_name", "priority", "status", "project", "created_at")
    list_filter = ("status", "priority")
    search_fields = ("title", "client_name")
