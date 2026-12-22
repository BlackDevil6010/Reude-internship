from decimal import Decimal

from rest_framework import serializers

from .models import (
    Milestone,
    Project,
    ProjectClientRequest,
    ProjectComment,
    ProjectMaterialRequest,
    ProjectMember,
    ProjectRequirement,
    ProjectTimeline,
    SalesProjectConnectRequest,
    Task,
    TaskComment,
)


class ProjectMemberSerializer(serializers.ModelSerializer):
    user_email = serializers.EmailField(source="user.email", read_only=True)
    user_name = serializers.SerializerMethodField()

    class Meta:
        model = ProjectMember
        fields = [
            "id",
            "project",
            "user",
            "user_email",
            "user_name",
            "role_in_project",
            "assigned_at",
        ]
        read_only_fields = ["id", "assigned_at"]

    def get_user_name(self, obj) -> str:
        return obj.user.get_full_name()


class MilestoneSerializer(serializers.ModelSerializer):
    class Meta:
        model = Milestone
        fields = [
            "id",
            "project",
            "title",
            "description",
            "due_date",
            "is_completed",
            "completed_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "completed_at", "created_at", "updated_at"]


class TaskCommentSerializer(serializers.ModelSerializer):
    author_email = serializers.EmailField(source="author.email", read_only=True)
    author_name = serializers.SerializerMethodField()

    class Meta:
        model = TaskComment
        fields = [
            "id",
            "task",
            "author",
            "author_email",
            "author_name",
            "content",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "task", "author", "created_at", "updated_at"]

    def get_author_name(self, obj) -> str:
        return obj.author.get_full_name()


class TaskSerializer(serializers.ModelSerializer):
    project_name = serializers.CharField(source="project.name", read_only=True)
    project_code = serializers.CharField(source="project.code", read_only=True)
    milestone_title = serializers.CharField(
        source="milestone.title", read_only=True, default=None
    )
    assigned_to_email = serializers.EmailField(
        source="assigned_to.email", read_only=True, default=None
    )
    assigned_to_name = serializers.SerializerMethodField()
    comments_count = serializers.IntegerField(source="comments.count", read_only=True)

    class Meta:
        model = Task
        fields = [
            "id",
            "project",
            "project_name",
            "project_code",
            "milestone",
            "milestone_title",
            "title",
            "description",
            "assigned_to",
            "assigned_to_email",
            "assigned_to_name",
            "priority",
            "status",
            "due_date",
            "comments_count",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_by", "created_at", "updated_at"]

    def get_assigned_to_name(self, obj) -> str | None:
        if obj.assigned_to is None:
            return None
        return obj.assigned_to.get_full_name()


class ProjectSerializer(serializers.ModelSerializer):
    manager_email = serializers.EmailField(
        source="manager.email", read_only=True, default=None
    )
    manager_name = serializers.SerializerMethodField()
    department_name = serializers.CharField(
        source="department.name", read_only=True, default=None
    )
    budget_remaining = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True
    )
    budget_utilization_pct = serializers.FloatField(read_only=True)
    tasks_total = serializers.IntegerField(source="tasks.count", read_only=True)
    tasks_completed = serializers.SerializerMethodField()
    completion_pct = serializers.SerializerMethodField()
    members_count = serializers.IntegerField(source="members.count", read_only=True)

    class Meta:
        model = Project
        fields = [
            "id",
            "code",
            "name",
            "description",
            "objectives",
            "department",
            "department_name",
            "manager",
            "manager_email",
            "manager_name",
            "start_date",
            "deadline",
            "priority",
            "status",
            "budget_allocated",
            "budget_spent",
            "budget_remaining",
            "budget_utilization_pct",
            "tasks_total",
            "tasks_completed",
            "completion_pct",
            "members_count",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_by", "created_at", "updated_at"]

    def get_manager_name(self, obj) -> str | None:
        if obj.manager is None:
            return None
        return obj.manager.get_full_name()

    def get_tasks_completed(self, obj) -> int:
        return obj.tasks.filter(status=Task.Status.DONE).count()

    def get_completion_pct(self, obj) -> float:
        total = obj.tasks.count()
        if total == 0:
            return 100.0 if obj.status == Project.Status.COMPLETED else 0.0
        done = obj.tasks.filter(status=Task.Status.DONE).count()
        return round((done / total) * 100, 2)


class ProjectExpenseRequestSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    category = serializers.CharField(max_length=100, default="PROJECT_EXPENSE")
    amount = serializers.DecimalField(max_digits=14, decimal_places=2)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    expense_date = serializers.DateField(required=False)

    def validate_amount(self, value):
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Expense amount must be greater than zero.")
        return value


class ProjectRequirementSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProjectRequirement
        fields = [
            "id",
            "project",
            "title",
            "description",
            "is_completed",
            "order",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class ProjectCommentSerializer(serializers.ModelSerializer):
    author_email = serializers.EmailField(source="author.email", read_only=True)
    author_name = serializers.SerializerMethodField()

    class Meta:
        model = ProjectComment
        fields = [
            "id",
            "project",
            "author",
            "author_email",
            "author_name",
            "content",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "author", "created_at", "updated_at"]

    def get_author_name(self, obj) -> str:
        return obj.author.get_full_name()


class ProjectTimelineSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProjectTimeline
        fields = [
            "id",
            "project",
            "phase_name",
            "start_date",
            "end_date",
            "status",
            "progress",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate(self, attrs):
        start = attrs.get("start_date") or (
            self.instance.start_date if self.instance else None
        )
        end = attrs.get("end_date") or (
            self.instance.end_date if self.instance else None
        )
        if start and end and end < start:
            raise serializers.ValidationError(
                {"end_date": "End date cannot be before start date."}
            )
        return attrs


class ProjectClientRequestSerializer(serializers.ModelSerializer):
    project_name = serializers.CharField(
        source="project.name", read_only=True, default=None
    )
    project_code = serializers.CharField(
        source="project.code", read_only=True, default=None
    )
    created_by_email = serializers.EmailField(
        source="created_by.email", read_only=True, default=None
    )

    class Meta:
        model = ProjectClientRequest
        fields = [
            "id",
            "title",
            "client_name",
            "description",
            "priority",
            "status",
            "project",
            "project_name",
            "project_code",
            "created_by",
            "created_by_email",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_by", "created_at", "updated_at"]


class ProjectMaterialRequestSerializer(serializers.ModelSerializer):
    project_name = serializers.CharField(source="project.name", read_only=True)
    project_code = serializers.CharField(source="project.code", read_only=True)
    requested_by_email = serializers.EmailField(
        source="requested_by.email", read_only=True, default=None
    )

    class Meta:
        model = ProjectMaterialRequest
        fields = [
            "id",
            "request_number",
            "project",
            "project_name",
            "project_code",
            "product_sku",
            "product_name",
            "quantity",
            "needed_by",
            "status",
            "notes",
            "requested_by",
            "requested_by_email",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "request_number",
            "requested_by",
            "created_at",
            "updated_at",
        ]

    def validate_quantity(self, value):
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Quantity must be greater than zero.")
        return value


class SalesProjectConnectRequestSerializer(serializers.ModelSerializer):
    project_name = serializers.CharField(source="project.name", read_only=True, default=None)
    project_code = serializers.CharField(source="project.code", read_only=True, default=None)
    created_by_email = serializers.EmailField(
        source="created_by.email", read_only=True, default=None
    )
    handled_by_email = serializers.EmailField(
        source="handled_by.email", read_only=True, default=None
    )

    class Meta:
        model = SalesProjectConnectRequest
        fields = [
            "id",
            "request_number",
            "title",
            "client_name",
            "sales_order_number",
            "priority",
            "status",
            "target_delivery_date",
            "estimated_budget",
            "description",
            "project",
            "project_name",
            "project_code",
            "project_notes",
            "created_by",
            "created_by_email",
            "handled_by",
            "handled_by_email",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "request_number",
            "created_by",
            "handled_by",
            "created_at",
            "updated_at",
        ]

