from django.urls import path

from .views import CommunicationMessageListCreateView, CommunicationsDirectoryView

app_name = "communications"

urlpatterns = [
    path("directory/", CommunicationsDirectoryView.as_view(), name="communications-directory"),
    path("messages/", CommunicationMessageListCreateView.as_view(), name="communications-messages"),
]
