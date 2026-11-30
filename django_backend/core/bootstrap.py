import logging
import os
import sys
import threading
import uuid
from pathlib import Path

from django.conf import settings
from django.core.management import call_command
from django.db import connection, connections

logger = logging.getLogger(__name__)

_BOOTSTRAP_LOCK = threading.Lock()
_DB_READY = False


def is_db_ready() -> bool:
    return _DB_READY


def _is_test_runtime() -> bool:
    if getattr(settings, 'TESTING', False) or 'test' in sys.argv:
        return True
    db_name = str(settings.DATABASES.get('default', {}).get('NAME', ''))
    return db_name == ':memory:' or 'memorydb' in db_name


def _switch_to_vercel_sqlite_fallback() -> None:
    sqlite_path = Path('/tmp/nuam_db.sqlite3')
    fallback_cfg = {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': sqlite_path,
        'ATOMIC_REQUESTS': False,
        'AUTOCOMMIT': True,
        'CONN_MAX_AGE': 0,
        'CONN_HEALTH_CHECKS': False,
        'OPTIONS': {},
        'TIME_ZONE': settings.TIME_ZONE,
    }
    try:
        connections['default'].close()
    except Exception:
        pass
    settings.DATABASES['default'] = fallback_cfg
    connections.databases['default'] = fallback_cfg
    try:
        del connections['default']
    except Exception:
        pass
    settings.SESSION_ENGINE = 'django.contrib.sessions.backends.signed_cookies'


def _seed_initial_data() -> None:
    from core.models import AuditLog, Dj1948Batch, NuamUser, TaxQualification

    admin_email = os.environ.get('NUAM_DEFAULT_ADMIN_EMAIL', 'admin@nuam.com').strip().lower()
    admin_password = os.environ.get('NUAM_DEFAULT_ADMIN_PASSWORD', 'nuam2026').strip()

    admin_user = NuamUser.objects.filter(email__iexact=admin_email).first()
    if admin_user:
        changed_fields = []
        if not admin_user.is_staff:
            admin_user.is_staff = True
            changed_fields.append('is_staff')
        if not admin_user.is_superuser:
            admin_user.is_superuser = True
            changed_fields.append('is_superuser')
        if not admin_user.active:
            admin_user.active = True
            changed_fields.append('active')
        if not admin_user.is_active:
            admin_user.is_active = True
            changed_fields.append('is_active')
        if admin_user.role != 'admin':
            admin_user.role = 'admin'
            changed_fields.append('role')
        if admin_user.username != admin_email:
            admin_user.username = admin_email
            changed_fields.append('username')
        if not admin_user.has_usable_password():
            admin_user.set_password(admin_password)
            changed_fields.append('password')
        if changed_fields:
            admin_user.save(update_fields=changed_fields)
    else:
        deterministic_id = uuid.uuid5(uuid.NAMESPACE_DNS, f'nuam-admin:{admin_email}')
        admin_user = NuamUser.objects.create_superuser(
            id=deterministic_id,
            email=admin_email,
            password=admin_password,
            full_name='Administrador NUAM',
            market='REGIONAL',
        )

    seed_accounts = [
        ('operador@nuam.com', 'Operador Bursátil NUAM', 'operador', 'CL'),
        ('consultor@nuam.com', 'Consultor Tributario NUAM', 'consultor', 'REGIONAL'),
        ('emisor.lima@nuam.com', 'Custodio Institucional BVL', 'cliente', 'PE'),
    ]
    for email, full_name, role, market in seed_accounts:
        user_obj = NuamUser.objects.filter(email__iexact=email).first()
        if not user_obj:
            NuamUser.objects.create_user(
                id=uuid.uuid5(uuid.NAMESPACE_DNS, f'nuam-user:{email}'),
                email=email,
                password=admin_password,
                full_name=full_name,
                role=role,
                market=market,
                active=True,
            )
        elif not user_obj.has_usable_password():
            user_obj.set_password(admin_password)
            user_obj.save(update_fields=['password'])

    oper_user = NuamUser.objects.filter(role='operador').first() or admin_user

    if TaxQualification.objects.count() == 0:
        seed_quals = [
            ('Banco de Chile S.A.', '97.004.000-5', 'CL', 2025, 'Dividendos Ordinarios DJ1948', 185000000, 0.273972, 0.145, 0.05, 'VIGENTE', admin_user),
            ('Sociedad Química y Minera (SQM)', '93.007.000-9', 'CL', 2024, 'Dividendos Provisorios Art. 14', 142000000, 0.265, 0.125, 0.04, 'PRESENTADO', oper_user),
            ('Cencosud S.A.', '93.834.000-5', 'CL', 2026, 'Dividendos Ordinarios DJ1948', 84500000, 0.273972, 0.145, 0.05, 'BORRADOR', oper_user),
            ('Credicorp Ltd.', '20100047218', 'PE', 2025, 'Dividendos Acciones Comunes BVL', 112000000, 0.05, 0.295, 0.0, 'VIGENTE', admin_user),
            ('Ferreycorp S.A.A.', '20100028698', 'PE', 2024, 'Distribución Societaria SUNAT', 68400000, 0.05, 0.295, 0.0, 'PRESENTADO', oper_user),
            ('Grupo Energía Bogotá S.A.', '899.999.082-3', 'CO', 2025, 'Utilidades Gravadas DIAN', 96500000, 0.1, 0.35, 0.075, 'VIGENTE', admin_user),
            ('Bancolombia S.A.', '890.903.938-8', 'CO', 2023, 'Dividendos INCRNGO BVC', 74000000, 0.08, 0.2, 0.04, 'PRESENTADO', admin_user),
            ('Ecopetrol S.A.', '899.999.068-1', 'CO', 2026, 'Utilidades Gravadas Estatuto DIAN', 108000000, 0.1, 0.35, 0.075, 'BORRADOR', oper_user),
        ]
        for emisor, rut, mercado, ejercicio, renta, monto, f8, f10, f15, estado, owner in seed_quals:
            TaxQualification.objects.create(
                emisor=emisor,
                rut_emisor=rut,
                mercado=mercado,
                ejercicio=ejercicio,
                tipo_renta=renta,
                monto_bruto=monto,
                factor_8=f8,
                factor_10=f10,
                factor_15=f15,
                estado=estado,
                owner=owner,
                created_by_name=owner.full_name,
            )

    if Dj1948Batch.objects.count() == 0:
        Dj1948Batch.objects.create(
            display_id=1,
            file_name='DJ1948_2024_SANTIAGO_CONSOLIDADO.csv',
            ejercicio=2024,
            process_type='Declaración Jurada 1948 (Retiros y Dividendos Distribuidos)',
            processed_count=42,
            success_count=42,
            error_count=0,
            estado='EXITOSO',
            owner=admin_user,
            uploaded_by_name=admin_user.full_name,
        )
        Dj1948Batch.objects.create(
            display_id=2,
            file_name='DJ1948_2025_LIMA_BOGOTA_LOTE2.csv',
            ejercicio=2025,
            process_type='Calificación de Factores Bursátiles NUAM',
            processed_count=28,
            success_count=27,
            error_count=1,
            estado='CON_ERRORES',
            owner=oper_user,
            uploaded_by_name=oper_user.full_name,
        )

    if AuditLog.objects.count() == 0:
        AuditLog.objects.create(
            action='PRESENTACION_DJ1948',
            module='DJ1948',
            user_name=admin_user.full_name,
            user_id=str(admin_user.id),
            ip_address='190.162.44.18',
            hash_code='#A94F21C8',
            detail='Folio DJ1948-2024-884120 emitido (2 registros consolidados).',
        )
        AuditLog.objects.create(
            action='CARGA_MASIVA',
            module='CARGA_ARCHIVO',
            user_name=oper_user.full_name,
            user_id=str(oper_user.id),
            ip_address='190.162.44.22',
            hash_code='#7B31E904',
            detail='DJ1948_2025_LIMA_BOGOTA_LOTE2.csv (27 exitosos, 1 errores)',
        )


def _prepare_active_database() -> None:
    from django.db.migrations.executor import MigrationExecutor
    from core.models import NuamUser
    from core.supabase_client import hydrate_from_supabase, is_sqlite_runtime

    required_tables = {
        'nuam_users',
        'django_content_type',
        'django_admin_log',
        'tax_qualifications',
    }
    existing_tables = set(connection.introspection.table_names())
    has_pending_migrations = False
    if not required_tables.issubset(existing_tables):
        has_pending_migrations = True
    else:
        try:
            executor = MigrationExecutor(connection)
            targets = executor.loader.graph.leaf_nodes()
            has_pending_migrations = bool(executor.migration_plan(targets))
        except Exception:
            has_pending_migrations = True

    if has_pending_migrations:
        try:
            call_command('migrate', interactive=False, fake_initial=True, verbosity=0)
        except Exception as mig_exc:
            # Si otro worker serverless ejecutó migrate en paralelo, validar si las tablas ya están listas
            try:
                NuamUser.objects.exists()
            except Exception:
                raise mig_exc

    # Verifica lectura real sobre nuam_users antes de dar la DB por operativa
    NuamUser.objects.exists()
    if is_sqlite_runtime():
        hydrate_from_supabase(force=True)
    _seed_initial_data()


def ensure_database_ready() -> None:
    global _DB_READY
    if _DB_READY or _is_test_runtime():
        return

    with _BOOTSTRAP_LOCK:
        if _DB_READY or _is_test_runtime():
            return
        try:
            _prepare_active_database()
            _DB_READY = True
            return
        except Exception as primary_exc:
            logger.warning(
                'Base de datos primaria no operativa (%s: %s).',
                primary_exc.__class__.__name__,
                primary_exc,
            )

        if os.environ.get('VERCEL') == '1' and settings.DATABASES['default']['ENGINE'] != 'django.db.backends.sqlite3':
            try:
                _switch_to_vercel_sqlite_fallback()
                _prepare_active_database()
                _DB_READY = True
                return
            except Exception:
                logger.exception('Fallo incluso en fallback SQLite de emergencia.')
