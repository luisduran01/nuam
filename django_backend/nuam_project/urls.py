from django.contrib import admin
from django.urls import include, path
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.generic import TemplateView

home_view = ensure_csrf_cookie(TemplateView.as_view(template_name='core/landing.html'))

urlpatterns = [
    path('', home_view, name='home'),
    path('admin/', admin.site.urls),
    path('api/', include('core.urls')),
]
