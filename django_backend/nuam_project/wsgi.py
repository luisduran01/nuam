import logging
import os
from django.core.wsgi import get_wsgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'nuam_project.settings')

logger = logging.getLogger(__name__)
application = get_wsgi_application()


def _bootstrap_database():
    """
    Garantiza que las tablas de Django Admin y el usuario administrador inicial
    existan al arrancar en entornos serverless (ej. SQLite en /tmp o DB recién creada)
    para evitar Server Error (500) al iniciar sesión en /admin/.
    """
    try:
        from django.core.management import call_command
        from django.db import connection
        from core.models import NuamUser

        existing_tables = set(connection.introspection.table_names())
        required_tables = {'nuam_users', 'django_session', 'django_admin_log'}
        if not required_tables.issubset(existing_tables):
            call_command('migrate', interactive=False, verbosity=0)

        if not NuamUser.objects.filter(is_superuser=True, active=True).exists():
            import uuid

            admin_email = os.environ.get('NUAM_DEFAULT_ADMIN_EMAIL', 'admin@nuam.com').strip().lower()
            admin_password = os.environ.get('NUAM_DEFAULT_ADMIN_PASSWORD', 'nuam2026').strip()
            existing = NuamUser.objects.filter(email__iexact=admin_email).first()
            if existing:
                existing.is_staff = True
                existing.is_superuser = True
                existing.active = True
                existing.is_active = True
                existing.role = 'admin'
                if not existing.has_usable_password():
                    existing.set_password(admin_password)
                existing.save()
            else:
                deterministic_id = uuid.uuid5(uuid.NAMESPACE_DNS, f'nuam-admin:{admin_email}')
                NuamUser.objects.create_superuser(
                    id=deterministic_id,
                    email=admin_email,
                    password=admin_password,
                    full_name='Administrador NUAM',
                    market='REGIONAL',
                )
    except Exception:
        logger.exception('Bootstrap inicial de base de datos omitido o diferido.')


_bootstrap_database()
app = application
