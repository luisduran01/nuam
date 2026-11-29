from contextlib import contextmanager
from decimal import Decimal
from functools import lru_cache
import logging
import os
import sys
import threading
import time
from typing import Optional
import uuid

from django.conf import settings
from django.utils.dateparse import parse_datetime
from supabase import Client, create_client

logger = logging.getLogger(__name__)

_SYNC_STATE = threading.local()
_HYDRATE_LOCK = threading.Lock()
_LAST_HYDRATE_TS = 0.0


def is_supabase_sync_suppressed() -> bool:
    return bool(getattr(_SYNC_STATE, 'suppressed', False))


@contextmanager
def suppress_supabase_sync():
    prev = getattr(_SYNC_STATE, 'suppressed', False)
    _SYNC_STATE.suppressed = True
    try:
        yield
    finally:
        _SYNC_STATE.suppressed = prev


def _is_test_runtime() -> bool:
    if getattr(settings, 'TESTING', False) or 'test' in sys.argv:
        return True
    db_name = str(settings.DATABASES.get('default', {}).get('NAME', ''))
    return db_name == ':memory:' or 'memorydb' in db_name


def is_sqlite_runtime() -> bool:
    engine = str(settings.DATABASES.get('default', {}).get('ENGINE', ''))
    return 'sqlite' in engine


@lru_cache(maxsize=1)
def get_supabase_client() -> Optional[Client]:
    url = os.environ.get('SUPABASE_URL', '').strip()
    key = os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '').strip()
    if not url or not key:
        return None
    return create_client(url, key)


def is_supabase_configured() -> bool:
    return bool(
        os.environ.get('SUPABASE_URL', '').strip()
        and os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '').strip()
    )


def _iso_or_none(dt) -> Optional[str]:
    if dt is None:
        return None
    return dt.isoformat()


def _serialize_user(user) -> dict:
    return {
        'id': str(user.id),
        'password': user.password or '',
        'last_login': _iso_or_none(user.last_login),
        'is_superuser': bool(user.is_superuser),
        'username': (user.username or user.email or '').strip().lower()[:150],
        'first_name': user.first_name or '',
        'last_name': user.last_name or '',
        'is_staff': bool(user.is_staff),
        'is_active': bool(user.is_active),
        'date_joined': _iso_or_none(user.date_joined),
        'auth_uid': str(user.auth_uid) if user.auth_uid else None,
        'email': (user.email or '').strip().lower(),
        'full_name': user.full_name or '',
        'role': user.role or 'consultor',
        'market': user.market or 'REGIONAL',
        'active': bool(user.active),
        'last_login_at': _iso_or_none(user.last_login_at),
        'created_at': _iso_or_none(user.created_at),
        'updated_at': _iso_or_none(user.updated_at),
    }


def _serialize_qualification(qual) -> dict:
    return {
        'id': str(qual.id),
        'emisor': qual.emisor,
        'rut_emisor': qual.rut_emisor,
        'mercado': qual.mercado,
        'ejercicio': int(qual.ejercicio),
        'tipo_renta': qual.tipo_renta,
        'monto_bruto': str(qual.monto_bruto if isinstance(qual.monto_bruto, Decimal) else Decimal(str(qual.monto_bruto or 0))),
        'factor_8': str(qual.factor_8 if isinstance(qual.factor_8, Decimal) else Decimal(str(qual.factor_8 or 0))),
        'factor_10': str(qual.factor_10 if isinstance(qual.factor_10, Decimal) else Decimal(str(qual.factor_10 or 0))),
        'factor_15': str(qual.factor_15 if isinstance(qual.factor_15, Decimal) else Decimal(str(qual.factor_15 or 0))),
        'estado': qual.estado,
        'owner_id': str(qual.owner_id) if qual.owner_id else None,
        'created_by_name': qual.created_by_name or '',
        'created_at': _iso_or_none(qual.created_at),
        'updated_at': _iso_or_none(qual.updated_at),
    }


def _serialize_batch(batch) -> dict:
    return {
        'id': str(batch.id),
        'display_id': int(batch.display_id),
        'file_name': batch.file_name,
        'ejercicio': int(batch.ejercicio),
        'process_type': batch.process_type,
        'processed_count': int(batch.processed_count),
        'success_count': int(batch.success_count),
        'error_count': int(batch.error_count),
        'estado': batch.estado,
        'owner_id': str(batch.owner_id) if batch.owner_id else None,
        'uploaded_by_name': batch.uploaded_by_name or '',
        'created_at': _iso_or_none(batch.created_at),
    }


def _serialize_audit(audit) -> dict:
    return {
        'id': str(audit.id),
        'action': audit.action,
        'module': audit.module,
        'user_name': audit.user_name,
        'user_id': audit.user_id,
        'ip_address': audit.ip_address,
        'hash_code': audit.hash_code,
        'detail': audit.detail,
        'created_at': _iso_or_none(audit.created_at),
    }


def _should_sync_to_supabase() -> bool:
    return (
        not _is_test_runtime()
        and not is_supabase_sync_suppressed()
        and is_sqlite_runtime()
        and is_supabase_configured()
    )


def sync_model_instance(instance) -> None:
    """Sincroniza altas/actualizaciones hacia Supabase REST cuando Django opera sobre SQLite."""
    if not _should_sync_to_supabase():
        return
    client = get_supabase_client()
    if not client:
        return

    from .models import AuditLog, Dj1948Batch, NuamUser, TaxQualification

    try:
        if isinstance(instance, NuamUser):
            client.table('nuam_users').upsert(_serialize_user(instance), on_conflict='id').execute()
        elif isinstance(instance, TaxQualification):
            client.table('tax_qualifications').upsert(
                _serialize_qualification(instance), on_conflict='id'
            ).execute()
        elif isinstance(instance, Dj1948Batch):
            client.table('dj1948_batches').upsert(
                _serialize_batch(instance), on_conflict='id'
            ).execute()
        elif isinstance(instance, AuditLog):
            client.table('audit_logs').upsert(_serialize_audit(instance), on_conflict='id').execute()
    except Exception as exc:
        logger.warning('No se pudo sincronizar %s con Supabase REST: %s', instance.__class__.__name__, exc)


def delete_model_instance(instance) -> None:
    """Replica eliminaciones hacia Supabase REST cuando Django opera sobre SQLite."""
    if not _should_sync_to_supabase():
        return
    client = get_supabase_client()
    if not client:
        return

    from .models import AuditLog, Dj1948Batch, NuamUser, TaxQualification

    table_name = None
    if isinstance(instance, NuamUser):
        table_name = 'nuam_users'
    elif isinstance(instance, TaxQualification):
        table_name = 'tax_qualifications'
    elif isinstance(instance, Dj1948Batch):
        table_name = 'dj1948_batches'
    elif isinstance(instance, AuditLog):
        table_name = 'audit_logs'

    if not table_name or not getattr(instance, 'id', None):
        return
    try:
        client.table(table_name).delete().eq('id', str(instance.id)).execute()
    except Exception as exc:
        logger.warning('No se pudo eliminar registro en %s de Supabase REST: %s', table_name, exc)


def sync_queryset_to_supabase(queryset) -> None:
    if not _should_sync_to_supabase():
        return
    for obj in queryset:
        sync_model_instance(obj)


def _parse_uuid(value) -> Optional[uuid.UUID]:
    if not value:
        return None
    try:
        return uuid.UUID(str(value))
    except (TypeError, ValueError):
        return None


def _parse_dt(value):
    if not value or not isinstance(value, str):
        return None
    return parse_datetime(value)


def hydrate_from_supabase(force: bool = False) -> bool:
    """
    Hidrata la base SQLite local/efímera desde las tablas de Supabase REST.
    Evita pérdida de usuarios y registros entre cold starts o lambdas serverless.
    """
    global _LAST_HYDRATE_TS

    if _is_test_runtime() or not is_sqlite_runtime() or not is_supabase_configured():
        return False

    now = time.monotonic()
    if not force and (now - _LAST_HYDRATE_TS) < 8.0:
        return False

    with _HYDRATE_LOCK:
        now = time.monotonic()
        if not force and (now - _LAST_HYDRATE_TS) < 8.0:
            return False

        client = get_supabase_client()
        if not client:
            return False

        from .models import AuditLog, Dj1948Batch, NuamUser, TaxQualification

        try:
            users_rows = (client.table('nuam_users').select('*').execute()).data or []
            quals_rows = (client.table('tax_qualifications').select('*').execute()).data or []
            batches_rows = (client.table('dj1948_batches').select('*').execute()).data or []
            audit_rows = (
                client.table('audit_logs').select('*').order('created_at', desc=True).limit(200).execute()
            ).data or []
        except Exception as exc:
            logger.warning('No fue posible hidratar desde Supabase REST: %s', exc)
            return False

        with suppress_supabase_sync():
            for row in users_rows:
                uid = _parse_uuid(row.get('id'))
                email = str(row.get('email') or '').strip().lower()
                if not uid or not email:
                    continue
                existing = NuamUser.objects.filter(id=uid).first() or NuamUser.objects.filter(
                    email__iexact=email
                ).first()
                defaults = {
                    'email': email,
                    'username': str(row.get('username') or email).strip().lower()[:150],
                    'password': row.get('password') or '',
                    'full_name': row.get('full_name') or email.partition('@')[0],
                    'role': row.get('role') or 'consultor',
                    'market': row.get('market') or 'REGIONAL',
                    'active': bool(row.get('active', True)),
                    'is_active': bool(row.get('is_active', row.get('active', True))),
                    'is_staff': bool(row.get('is_staff', row.get('role') == 'admin')),
                    'is_superuser': bool(row.get('is_superuser', False)),
                    'first_name': row.get('first_name') or '',
                    'last_name': row.get('last_name') or '',
                    'auth_uid': _parse_uuid(row.get('auth_uid')),
                    'last_login': _parse_dt(row.get('last_login')),
                    'last_login_at': _parse_dt(row.get('last_login_at')),
                }
                if existing:
                    for key, val in defaults.items():
                        setattr(existing, key, val)
                    existing.save()
                else:
                    NuamUser.objects.create(id=uid, **defaults)

            user_ids = {str(u_id) for u_id in NuamUser.objects.values_list('id', flat=True)}

            for row in quals_rows:
                qid = _parse_uuid(row.get('id'))
                if not qid:
                    continue
                owner_id = str(row.get('owner_id')) if row.get('owner_id') else None
                if owner_id not in user_ids:
                    owner_id = None
                TaxQualification.objects.update_or_create(
                    id=qid,
                    defaults={
                        'emisor': row.get('emisor') or '',
                        'rut_emisor': row.get('rut_emisor') or '',
                        'mercado': row.get('mercado') or 'CL',
                        'ejercicio': int(row.get('ejercicio') or 2024),
                        'tipo_renta': row.get('tipo_renta') or 'Dividendos Ordinarios DJ1948',
                        'monto_bruto': Decimal(str(row.get('monto_bruto') or 0)),
                        'factor_8': Decimal(str(row.get('factor_8') or 0)),
                        'factor_10': Decimal(str(row.get('factor_10') or 0)),
                        'factor_15': Decimal(str(row.get('factor_15') or 0)),
                        'estado': row.get('estado') or 'BORRADOR',
                        'owner_id': owner_id,
                        'created_by_name': row.get('created_by_name') or 'Sistema NUAM',
                    },
                )

            for row in batches_rows:
                bid = _parse_uuid(row.get('id'))
                if not bid:
                    continue
                owner_id = str(row.get('owner_id')) if row.get('owner_id') else None
                if owner_id not in user_ids:
                    owner_id = None
                Dj1948Batch.objects.update_or_create(
                    id=bid,
                    defaults={
                        'display_id': int(row.get('display_id') or 1),
                        'file_name': row.get('file_name') or 'DJ1948.csv',
                        'ejercicio': int(row.get('ejercicio') or 2024),
                        'process_type': row.get('process_type') or 'Declaración Jurada 1948',
                        'processed_count': int(row.get('processed_count') or 0),
                        'success_count': int(row.get('success_count') or 0),
                        'error_count': int(row.get('error_count') or 0),
                        'estado': row.get('estado') or 'EXITOSO',
                        'owner_id': owner_id,
                        'uploaded_by_name': row.get('uploaded_by_name') or 'Sistema NUAM',
                    },
                )

            for row in audit_rows:
                aid = _parse_uuid(row.get('id'))
                if not aid:
                    continue
                AuditLog.objects.update_or_create(
                    id=aid,
                    defaults={
                        'action': row.get('action') or 'EVENTO',
                        'module': row.get('module') or 'SISTEMA',
                        'user_name': row.get('user_name') or 'Sistema NUAM',
                        'user_id': str(row.get('user_id') or 'system'),
                        'ip_address': row.get('ip_address') or '127.0.0.1',
                        'hash_code': row.get('hash_code') or '#00000000',
                        'detail': row.get('detail') or '',
                    },
                )

        _LAST_HYDRATE_TS = time.monotonic()
        return True


def sync_audit_to_supabase(payload: dict) -> None:
    """Replica opcional hacia la tabla audit_logs de Supabase."""
    if _is_test_runtime() or is_supabase_sync_suppressed():
        return
    client = get_supabase_client()
    if not client:
        return
    try:
        if payload.get('id'):
            client.table('audit_logs').upsert(payload, on_conflict='id').execute()
        else:
            client.table('audit_logs').insert(payload).execute()
    except Exception:
        pass
