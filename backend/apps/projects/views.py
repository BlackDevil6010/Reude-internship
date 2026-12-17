from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Count, Q, Sum
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.departments.models import Department
from apps.finance.serializers import ExpenseSerializer

from .models import Milestone, Project, ProjectMember, Task, TaskComment
from .permissions import IsProjectsDepartmentMember
from .serializers import (
    MilestoneSerializer,
    ProjectExpenseRequestSerializer,
    ProjectMemberSerializer,
    ProjectSerializer,
    TaskCommentSerializer,
    TaskSerializer,
)
from .services import request_project_expense


class ProjectViewSet(viewsets.ModelViewSet):
    """Manage projects, members, milestones, tasks, and expense requests."""

    serializer_class = ProjectSerializer
    permission_classes = [IsAuthenticated, IsProjectsDepartmentMember]

    def get_queryset(self):
        qs = Project.objects.select_related("manager", "department", "created_by").all()
        proj_status = self.request.query_params.get("status")
        priority = self.request.query_params.get("priority")
        manager = self.request.query_params.get("manager")
        search = self.request.query_params.get("search")
        if proj_status:
            qs = qs.filter(status=proj_status)
        if priority:
            qs = qs.filter(priority=priority)
        if manager:
            qs = qs.filter(manager_id=manager)
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(code__icontains=search))
        return qs

    def perform_create(self, serializer):
        department = serializer.validated_data.get("department")
        if department is None:
            department = Department.objects.filter(code=Department.Code.PROJECTS).first()
        serializer.save(created_by=self.request.user, department=department)

    @action(detail=True, methods=["get", "post"], url_path="members")
    def members(self, request, pk=None):
        project = self.get_object()
        if request.method == "GET":
            qs = project.members.select_related("user").all()
            return Response(ProjectMemberSerializer(qs, many=True).data)

        data = request.data.copy()
        data["project"] = str(project.id)
        serializer = ProjectMemberSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        member = serializer.save()
        return Response(
            ProjectMemberSerializer(member).data, status=status.HTTP_201_CREATED
        )

    @action(
        detail=True,
        methods=["delete"],
        url_path=r"members/(?P<member_id>[^/.]+)",
    )
    def remove_member(self, request, pk=None, member_id=None):
        project = self.get_object()
        member = get_object_or_404(ProjectMember, id=member_id, project=project)
        member.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=["get", "post"], url_path="milestones")
    def milestones(self, request, pk=None):
        project = self.get_object()
        if request.method == "GET":
            qs = project.milestones.all()
            return Response(MilestoneSerializer(qs, many=True).data)

        data = request.data.copy()
        data["project"] = str(project.id)
        serializer = MilestoneSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        milestone = serializer.save()
        return Response(
            MilestoneSerializer(milestone).data, status=status.HTTP_201_CREATED
        )

    @action(detail=True, methods=["get", "post"], url_path="tasks")
    def tasks(self, request, pk=None):
        project = self.get_object()
        if request.method == "GET":
            qs = project.tasks.select_related("assigned_to", "milestone").all()
            return Response(TaskSerializer(qs, many=True).data)

        data = request.data.copy()
        data["project"] = str(project.id)
        serializer = TaskSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        task = serializer.save(created_by=request.user)
        return Response(TaskSerializer(task).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="request-expense")
    def request_expense(self, request, pk=None):
        project = self.get_object()
        serializer = ProjectExpenseRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            result = request_project_expense(
                project,
                title=serializer.validated_data["title"],
                category=serializer.validated_data["category"],
                amount=serializer.validated_data["amount"],
                description=serializer.validated_data.get("description", ""),
                expense_date=serializer.validated_data.get("expense_date"),
                requested_by=request.user,
                request=request,
            )
        except DjangoValidationError as exc:
            return Response(
                {"detail": exc.messages[0] if exc.messages else str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            {
                "expense": ExpenseSerializer(result["expense"]).data,
                "approval_request_id": result["approval_request_id"],
            },
            status=status.HTTP_201_CREATED,
        )


class MilestoneViewSet(viewsets.ModelViewSet):
    """Manage project milestones."""

    serializer_class = MilestoneSerializer
    permission_classes = [IsAuthenticated, IsProjectsDepartmentMember]

    def get_queryset(self):
        qs = Milestone.objects.select_related("project").all()
        project_id = self.request.query_params.get("project")
        is_completed = self.request.query_params.get("is_completed")
        if project_id:
            qs = qs.filter(project_id=project_id)
        if is_completed is not None:
            qs = qs.filter(is_completed=is_completed.lower() in ("true", "1", "yes"))
        return qs


class TaskViewSet(viewsets.ModelViewSet):
    """Manage project tasks and task comments."""

    serializer_class = TaskSerializer
    permission_classes = [IsAuthenticated, IsProjectsDepartmentMember]

    def get_queryset(self):
        qs = Task.objects.select_related(
            "project", "milestone", "assigned_to", "created_by"
        ).all()
        project_id = self.request.query_params.get("project")
        task_status = self.request.query_params.get("status")
        priority = self.request.query_params.get("priority")
        assigned_to = self.request.query_params.get("assigned_to")
        if project_id:
            qs = qs.filter(project_id=project_id)
        if task_status:
            qs = qs.filter(status=task_status)
        if priority:
            qs = qs.filter(priority=priority)
        if assigned_to:
            qs = qs.filter(assigned_to_id=assigned_to)
        return qs

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=True, methods=["get", "post"], url_path="comments")
    def comments(self, request, pk=None):
        task = self.get_object()
        if request.method == "GET":
            qs = task.comments.select_related("author").all()
            return Response(TaskCommentSerializer(qs, many=True).data)

        serializer = TaskCommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        comment = serializer.save(task=task, author=request.user)
        return Response(
            TaskCommentSerializer(comment).data, status=status.HTTP_201_CREATED
        )


class ProjectsDashboardView(APIView):
    """Projects KPIs, task completion, employee workload, and budget utilization."""

    permission_classes = [IsAuthenticated, IsProjectsDepartmentMember]

    def get(self, request):
        proj_agg = Project.objects.aggregate(
            total=Count("id"),
            planning=Count("id", filter=Q(status=Project.Status.PLANNING)),
            active=Count("id", filter=Q(status=Project.Status.ACTIVE)),
            on_hold=Count("id", filter=Q(status=Project.Status.ON_HOLD)),
            completed=Count("id", filter=Q(status=Project.Status.COMPLETED)),
            delayed=Count("id", filter=Q(status=Project.Status.DELAYED)),
            total_allocated=Coalesce(Sum("budget_allocated"), Decimal("0.00")),
            total_spent=Coalesce(Sum("budget_spent"), Decimal("0.00")),
        )

        task_agg = Task.objects.aggregate(
            total_tasks=Count("id"),
            completed_tasks=Count("id", filter=Q(status=Task.Status.DONE)),
            pending_tasks=Count("id", filter=~Q(status=Task.Status.DONE)),
        )
        total_tasks = task_agg["total_tasks"]
        completed_tasks = task_agg["completed_tasks"]
        completion_pct = (
            round((completed_tasks / total_tasks) * 100, 2) if total_tasks > 0 else 0.0
        )

        workload_qs = (
            Task.objects.filter(assigned_to__isnull=False)
            .values(
                "assigned_to",
                "assigned_to__email",
                "assigned_to__first_name",
                "assigned_to__last_name",
            )
            .annotate(
                total_tasks=Count("id"),
                pending_tasks=Count("id", filter=~Q(status=Task.Status.DONE)),
                completed_tasks=Count("id", filter=Q(status=Task.Status.DONE)),
            )
            .order_by("-pending_tasks", "-total_tasks")
        )
        employee_workload = [
            {
                "user_id": str(row["assigned_to"]),
                "email": row["assigned_to__email"],
                "full_name": (
                    f"{row['assigned_to__first_name']} {row['assigned_to__last_name']}".strip()
                    or row["assigned_to__email"]
                ),
                "total_tasks": row["total_tasks"],
                "pending_tasks": row["pending_tasks"],
                "completed_tasks": row["completed_tasks"],
            }
            for row in workload_qs
        ]

        total_allocated = float(proj_agg["total_allocated"])
        total_spent = float(proj_agg["total_spent"])
        overall_util = (
            round((total_spent / total_allocated) * 100, 2)
            if total_allocated > 0
            else 0.0
        )

        project_budgets = [
            {
                "id": str(p.id),
                "code": p.code,
                "name": p.name,
                "status": p.status,
                "budget_allocated": float(p.budget_allocated),
                "budget_spent": float(p.budget_spent),
                "utilization_pct": p.budget_utilization_pct,
            }
            for p in Project.objects.all()[:20]
        ]

        return Response(
            {
                "total": proj_agg["total"],
                "planning": proj_agg["planning"],
                "active": proj_agg["active"],
                "on_hold": proj_agg["on_hold"],
                "completed": proj_agg["completed"],
                "delayed": proj_agg["delayed"],
                "total_tasks": total_tasks,
                "pending_tasks": task_agg["pending_tasks"],
                "completed_tasks": completed_tasks,
                "completion_pct": completion_pct,
                "employee_workload": employee_workload,
                "budget_utilization": {
                    "total_allocated": round(total_allocated, 2),
                    "total_spent": round(total_spent, 2),
                    "remaining": round(total_allocated - total_spent, 2),
                    "utilization_pct": overall_util,
                    "projects": project_budgets,
                },
            }
        )


class ProjectsReportsView(APIView):
    """Structured operational reports for Projects & Super Admin."""

    permission_classes = [IsAuthenticated, IsProjectsDepartmentMember]

    def get(self, request):
        today = timezone.localdate()

        projects_by_status = list(
            Project.objects.values("status").annotate(count=Count("id")).order_by("status")
        )
        projects_by_priority = list(
            Project.objects.values("priority")
            .annotate(count=Count("id"))
            .order_by("priority")
        )
        tasks_by_status = list(
            Task.objects.values("status").annotate(count=Count("id")).order_by("status")
        )
        tasks_by_priority = list(
            Task.objects.values("priority").annotate(count=Count("id")).order_by("priority")
        )
        overdue_tasks_count = Task.objects.filter(
            due_date__lt=today
        ).exclude(status=Task.Status.DONE).count()

        milestone_agg = Milestone.objects.aggregate(
            total=Count("id"),
            completed=Count("id", filter=Q(is_completed=True)),
            pending=Count("id", filter=Q(is_completed=False)),
        )

        budget_summary = [
            {
                "id": str(p.id),
                "code": p.code,
                "name": p.name,
                "status": p.status,
                "budget_allocated": float(p.budget_allocated),
                "budget_spent": float(p.budget_spent),
                "budget_remaining": float(p.budget_remaining),
                "utilization_pct": p.budget_utilization_pct,
            }
            for p in Project.objects.all()
        ]

        return Response(
            {
                "generated_at": timezone.now().isoformat(),
                "projects_by_status": projects_by_status,
                "projects_by_priority": projects_by_priority,
                "tasks_by_status": tasks_by_status,
                "tasks_by_priority": tasks_by_priority,
                "overdue_tasks_count": overdue_tasks_count,
                "milestone_summary": milestone_agg,
                "budget_summary": budget_summary,
            }
        )
