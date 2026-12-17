from django.urls import path

from .views import EmployeeListView, MyEmployeeProfileView

app_name = "employees"

urlpatterns = [
    path("", EmployeeListView.as_view(), name="employee-list"),
    path("me/", MyEmployeeProfileView.as_view(), name="my-employee-profile"),
]
