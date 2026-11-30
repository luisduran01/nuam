from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    AuditLogViewSet,
    Dj1948BatchViewSet,
    TaxQualificationViewSet,
    UserViewSet,
    assistant_view,
    dashboard_summary_view,
    dj1948_present_view,
    dj1948_template_view,
    dj1948_validate_preview_view,
    frontend_access_view,
    health_view,
    login_view,
    logout_view,
    me_view,
    openapi_view,
    portal_login_view,
    portal_logout_view,
    portal_session_view,
    realtime_report_view,
    refresh_view,
    roles_view,
)

router = DefaultRouter(trailing_slash='/?')
router.register(r'users', UserViewSet, basename='users')
router.register(r'qualifications', TaxQualificationViewSet, basename='qualifications')
router.register(r'dj1948/batches', Dj1948BatchViewSet, basename='dj1948-batches')
router.register(r'audit', AuditLogViewSet, basename='audit')

urlpatterns = [
    path('health', health_view, name='health'),
    path('health/', health_view, name='health-slash'),
    path('openapi.json', openapi_view, name='openapi-json'),
    path('ai/assistant', assistant_view, name='ai-assistant'),
    path('auth/login', login_view, name='auth-login'),
    path('auth/frontend-access', frontend_access_view, name='auth-frontend-access'),
    path('auth/portal-login', portal_login_view, name='auth-portal-login'),
    path('auth/portal-session', portal_session_view, name='auth-portal-session'),
    path('auth/portal-logout', portal_logout_view, name='auth-portal-logout'),
    path('auth/refresh', refresh_view, name='auth-refresh'),
    path('auth/logout', logout_view, name='auth-logout'),
    path('auth/me', me_view, name='auth-me'),
    path('roles', roles_view, name='roles'),
    path('dashboard/summary', dashboard_summary_view, name='dashboard-summary'),
    path('dj1948/template', dj1948_template_view, name='dj1948-template'),
    path('dj1948/present', dj1948_present_view, name='dj1948-present'),
    path('dj1948/validate-preview', dj1948_validate_preview_view, name='dj1948-validate-preview'),
    path('dj1948/validate-preview/', dj1948_validate_preview_view, name='dj1948-validate-preview-slash'),
    path(
        'dj1948/batches/upload',
        Dj1948BatchViewSet.as_view({'post': 'upload'}),
        name='dj1948-batches-upload',
    ),
    path(
        'dj1948/batches/upload/',
        Dj1948BatchViewSet.as_view({'post': 'upload'}),
        name='dj1948-batches-upload-slash',
    ),
    path('reports/realtime', realtime_report_view, name='reports-realtime'),
    path('', include(router.urls)),
]
