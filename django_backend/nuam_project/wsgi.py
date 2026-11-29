import logging
import os
from django.core.wsgi import get_wsgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'nuam_project.settings')

logger = logging.getLogger(__name__)
application = get_wsgi_application()


def _bootstrap_database():
    """
    Garantiza que las tablas de Django, usuarios iniciales y registros base NUAM
    existan al arrancar en entornos serverless (ej. SQLite en /tmp o DB recién creada)
    para evitar errores 500 en /admin/ y poblar el portal operativo del backend.
    """
    try:
        import uuid
        from django.core.management import call_command
        from django.db import connection
        from core.models import AuditLog, Dj1948Batch, NuamUser, TaxQualification

        existing_tables = set(connection.introspection.table_names())
        required_tables = {'nuam_users', 'django_session', 'django_admin_log', 'tax_qualifications'}
        if not required_tables.issubset(existing_tables):
            call_command('migrate', interactive=False, verbosity=0)

        admin_email = os.environ.get('NUAM_DEFAULT_ADMIN_EMAIL', 'admin@nuam.com').strip().lower()
        admin_password = os.environ.get('NUAM_DEFAULT_ADMIN_PASSWORD', 'nuam2026').strip()

        admin_user = NuamUser.objects.filter(is_superuser=True, active=True).first()
        if not admin_user:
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
                admin_user = existing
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
        oper_user = admin_user
        for email, full_name, role, market in seed_accounts:
            user_obj = NuamUser.objects.filter(email__iexact=email).first()
            if not user_obj:
                user_obj = NuamUser.objects.create_user(
                    id=uuid.uuid5(uuid.NAMESPACE_DNS, f'nuam-user:{email}'),
                    email=email,
                    password=admin_password,
                    full_name=full_name,
                    role=role,
                    market=market,
                    active=True,
                )
            if role == 'operador':
                oper_user = user_obj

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
    except Exception:
        logger.exception('Bootstrap inicial de base de datos omitido o diferido.')


_bootstrap_database()
app = application
