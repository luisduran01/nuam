import os
from django.core.wsgi import get_wsgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'nuam_project.settings')

application = get_wsgi_application()

from core.bootstrap import ensure_database_ready  # noqa: E402

ensure_database_ready()
app = application
