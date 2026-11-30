import csv
import hashlib
import io
import json
import logging
import os
import re
import unicodedata
import uuid

import httpx
from django.contrib.auth import authenticate, login as django_login, logout as django_logout
from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.http import HttpResponse
from django.utils import timezone
try:
    from groq import APIConnectionError, APIStatusError, Groq, RateLimitError
except ImportError:
    Groq = None
    APIConnectionError = APIStatusError = RateLimitError = Exception
from rest_framework import status, viewsets
from rest_framework.authentication import SessionAuthentication
from rest_framework.decorators import action, api_view, authentication_classes, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.tokens import RefreshToken
try:
    from supabase_auth.errors import AuthApiError, AuthInvalidJwtError, AuthRetryableError
except ImportError:
    # supabase_auth optional – define fallback exceptions so code still runs
    class AuthApiError(Exception):
        pass
    class AuthInvalidJwtError(Exception):
        pass
    class AuthRetryableError(Exception):
        pass

from .bootstrap import ensure_database_ready
from .models import AuditLog, Dj1948Batch, NuamUser, TaxQualification
from .permissions import IsNuamAdmin, IsNuamOperatorOrAdmin
from .serializers import (
    ROLE_PERMISSIONS,
    AuditLogSerializer,
    Dj1948BatchSerializer,
    NuamUserSerializer,
    TaxQualificationSerializer,
)
from .supabase_client import (
    get_supabase_client,
    hydrate_from_supabase,
    sync_audit_to_supabase,
    sync_queryset_to_supabase,
)

ROLE_CATALOG = [
    {
        'role': 'admin',
        'label': 'Administrador',
        'description': 'Control total de usuarios, roles RBAC, calificaciones tributarias y presentación DJ1948.',
        'permissions': ROLE_PERMISSIONS['admin'],
    },
    {
        'role': 'operador',
        'label': 'Operador',
        'description': 'Creación/edición de calificaciones, carga masiva DJ1948 y reportes sin gestión de usuarios.',
        'permissions': ROLE_PERMISSIONS['operador'],
    },
    {
        'role': 'consultor',
        'label': 'Consultor',
        'description': 'Lectura de paneles tributarios, auditoría y exportación de reportes regulatorios.',
        'permissions': ROLE_PERMISSIONS['consultor'],
    },
    {
        'role': 'cliente',
        'label': 'Cliente',
        'description': 'Acceso de consulta para clientes y emisores del mercado.',
        'permissions': ROLE_PERMISSIONS['cliente'],
    },
]

logger = logging.getLogger(__name__)


class AssistantRateThrottle(SimpleRateThrottle):
    scope = 'assistant'

    def get_cache_key(self, request, view):
        if not request.user.is_authenticated:
            return None
        return self.cache_format % {
            'scope': getattr(view, 'throttle_scope', None) or self.scope,
            'ident': request.user.pk,
        }


def _client_ip(request) -> str:
    xff = request.META.get('HTTP_X_FORWARDED_FOR')
    if xff:
        return xff.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR', '127.0.0.1')


def _log_audit(request, action_name: str, module: str, detail: str, user_override=None):
    actor = user_override or getattr(request, 'user', None)
    user_name = getattr(actor, 'full_name', 'Sistema NUAM')
    user_id = str(getattr(actor, 'id', 'system'))
    raw = f'{action_name}:{module}:{user_id}:{timezone.now().isoformat()}'
    hash_code = '#' + hashlib.sha256(raw.encode('utf-8')).hexdigest()[:8].upper()
    ip_addr = _client_ip(request)
    log = AuditLog.objects.create(
        action=action_name,
        module=module,
        user_name=user_name,
        user_id=user_id,
        ip_address=ip_addr,
        hash_code=hash_code,
        detail=detail,
    )
    sync_audit_to_supabase({
        'id': str(log.id),
        'action': action_name,
        'module': module,
        'user_name': user_name,
        'user_id': user_id,
        'ip_address': ip_addr,
        'hash_code': hash_code,
        'detail': detail,
        'created_at': log.created_at.isoformat() if log.created_at else timezone.now().isoformat(),
    })
    return log


@api_view(['GET'])
@permission_classes([AllowAny])
def health_view(request):
    from django.conf import settings
    engine_path = settings.DATABASES.get('default', {}).get('ENGINE', '')
    db_mode = 'postgresql' if 'postgres' in engine_path else 'sqlite'
    return Response({
        'status': 'ok',
        'engine': 'django-rest-framework + ' + db_mode,
        'database': db_mode,
        'timestamp': timezone.now().isoformat(),
    })


@api_view(['GET'])
@permission_classes([AllowAny])
def openapi_view(request):
    return Response({
        'openapi': '3.0.3',
        'info': {
            'title': 'NUAM Plataforma Tributaria Django API',
            'version': '2026.2',
            'description': 'API REST corporativa en Django REST Framework para autenticación JWT, calificaciones tributarias, carga masiva DJ1948, reportes en tiempo real y auditoría SHA-256.',
        },
        'paths': {
            '/api/health': {'get': {'summary': 'Diagnóstico de salud y motor de base de datos'}},
            '/api/openapi.json': {'get': {'summary': 'Contrato OpenAPI 3.0.3'}},
            '/api/auth/login': {'get': {'summary': 'Información de login Supabase'}, 'post': {'summary': 'Canje de token Supabase por JWT NUAM'}},
            '/api/auth/portal-login': {'post': {'summary': 'Autenticación directa en servidor Django (JWT + Sesión)'}},
            '/api/auth/portal-session': {'get': {'summary': 'Validar sesión activa en Django'}},
            '/api/auth/portal-logout': {'post': {'summary': 'Cerrar sesión del portal Django'}},
            '/api/auth/refresh': {'post': {'summary': 'Renovar accessToken JWT'}},
            '/api/auth/me': {'get': {'summary': 'Perfil autenticado y permisos RBAC'}},
            '/api/roles': {'get': {'summary': 'Catálogo de roles RBAC'}},
            '/api/dashboard/summary': {'get': {'summary': 'Resumen ejecutivo consolidado'}},
            '/api/qualifications': {'get': {'summary': 'Listar calificaciones tributarias'}, 'post': {'summary': 'Crear calificación tributaria'}},
            '/api/qualifications/{id}': {'get': {'summary': 'Detalle'}, 'put': {'summary': 'Actualizar calificación'}, 'delete': {'summary': 'Eliminar calificación'}},
            '/api/dj1948/template': {'get': {'summary': 'Descargar plantilla CSV DJ1948'}},
            '/api/dj1948/batches': {'get': {'summary': 'Listar lotes DJ1948'}},
            '/api/dj1948/batches/upload': {'post': {'summary': 'Procesar carga masiva CSV DJ1948'}},
            '/api/dj1948/present': {'post': {'summary': 'Presentar calificaciones vigentes y emitir folio'}},
            '/api/reports/realtime': {'get': {'summary': 'Reporte consolidado en tiempo real'}},
            '/api/users': {'get': {'summary': 'Listar usuarios'}, 'post': {'summary': 'Crear usuario corporativo'}},
            '/api/audit': {'get': {'summary': 'Bitácora inmutable SHA-256'}},
            '/api/ai/assistant': {'post': {'summary': 'Consulta operativa al asistente IA'}},
        },
    })



@api_view(['POST'])
@permission_classes([IsAuthenticated])
@throttle_classes([AssistantRateThrottle])
def assistant_view(request):
    message = request.data.get('message')
    if not isinstance(message, str) or not message.strip():
        return Response(
            {'error': 'Debe ingresar una consulta.'},
            status=status.HTTP_400_BAD_REQUEST,
        )
    message = message.strip()
    if len(message) > 2000:
        return Response(
            {'error': 'La consulta no puede superar los 2000 caracteres.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    api_key = os.environ.get('GROQ_API_KEY', '').strip()
    qualifications = TaxQualification.objects.all()
    batches = Dj1948Batch.objects.all()
    if request.user.market != 'REGIONAL':
        qualifications = qualifications.filter(mercado=request.user.market)
        batches = batches.filter(owner__market=request.user.market)

    qualification_rows = list(
        qualifications.values(
            'emisor',
            'mercado',
            'ejercicio',
            'tipo_renta',
            'monto_bruto',
            'factor_8',
            'factor_10',
            'factor_15',
            'estado',
        ).order_by('-updated_at')[:30]
    )
    for row in qualification_rows:
        for field in ('monto_bruto', 'factor_8', 'factor_10', 'factor_15'):
            row[field] = str(row[field])

    batch_rows = list(
        batches.values(
            'process_type',
            'ejercicio',
            'processed_count',
            'success_count',
            'error_count',
            'estado',
            'created_at',
        ).order_by('-created_at')[:20]
    )
    for row in batch_rows:
        row['created_at'] = row['created_at'].isoformat()

    total_quals = qualifications.count()
    vigentes_count = qualifications.filter(estado='VIGENTE').count()
    borrador_count = qualifications.filter(estado='BORRADOR').count()
    presentadas_count = qualifications.filter(estado='PRESENTADO').count()
    total_monto = str(qualifications.aggregate(total=Sum('monto_bruto'))['total'] or 0)

    context = {
        'calificaciones': {
            'total': total_quals,
            'vigentes': vigentes_count,
            'borrador': borrador_count,
            'presentadas': presentadas_count,
            'monto_bruto_total': total_monto,
            'registros_recientes': qualification_rows,
        },
        'lotes_dj1948_recientes': batch_rows,
        'mercado_del_usuario': request.user.market,
    }

    if api_key and Groq is not None:
        model = os.environ.get('GROQ_MODEL', 'openai/gpt-oss-20b').strip()
        system_prompt = (
            'Eres el asistente operativo de NUAM para calificaciones tributarias y DJ1948. '
            'Responde en español, de forma clara y accionable, usando únicamente el contexto '
            'JSON proporcionado. No inventes cifras ni afirmes haber presentado declaraciones. '
            'No entregues asesoría legal o tributaria definitiva; indica cuándo una respuesta '
            'requiere validación profesional. El contexto incluye solo datos del mercado '
            'autorizado para el usuario.'
        )
        try:
            completion = Groq(api_key=api_key, timeout=20.0).chat.completions.create(
                model=model,
                messages=[
                    {'role': 'system', 'content': system_prompt},
                    {'role': 'system', 'content': json.dumps(context, ensure_ascii=False)},
                    {'role': 'user', 'content': message},
                ],
                temperature=0.2,
                max_completion_tokens=1024,
            )
            if completion.choices:
                answer = completion.choices[0].message.content
                if answer and answer.strip():
                    return Response({'response': answer.strip(), 'model': model})
        except (RateLimitError, APIConnectionError, APIStatusError, Exception):
            logger.warning('Groq unavailable; falling back to local NUAM context summary.')

    top_emisor = (
        f" · Emisor reciente: {qualification_rows[0]['emisor']} ({qualification_rows[0]['estado']})"
        if qualification_rows
        else ''
    )
    last_batch = (
        f" · Último lote DJ1948: {batch_rows[0]['process_type']} ({batch_rows[0]['estado']}, "
        f"{batch_rows[0]['success_count']}/{batch_rows[0]['processed_count']} exitosos)"
        if batch_rows
        else ''
    )
    fallback_answer = (
        f"Resumen operativo NUAM ({request.user.market}):\n"
        f"- Calificaciones totales: {total_quals} "
        f"({vigentes_count} vigentes, {borrador_count} en borrador, {presentadas_count} presentadas).\n"
        f"- Monto bruto consolidado: {total_monto}{top_emisor}{last_batch}.\n"
        "Nota: Consulta ejecutada en modo local gratuito sin costo de API externa. "
        "Valide toda cifra con su equipo tributario antes de presentar declaraciones."
    )
    return Response({'response': fallback_answer, 'model': 'nuam-local-context'})


@api_view(['GET', 'POST'])
@permission_classes([AllowAny])
def login_view(request):
    if request.method == 'GET':
        return Response({
            'detail': 'Autentique con email/password corporativo o canjee supabaseAccessToken por JWT NUAM.',
            'method': 'POST',
            'required_fields': ['email + password | supabaseAccessToken'],
        })

    email_input = request.data.get('email')
    password_input = request.data.get('password')
    if (
        isinstance(email_input, str)
        and isinstance(password_input, str)
        and email_input.strip()
        and password_input
    ):
        ensure_database_ready()
        hydrate_from_supabase()
        normalized_email = email_input.strip().lower()
        user = authenticate(request._request, username=normalized_email, password=password_input)
        if user is None:
            return Response(
                {'error': 'Credenciales corporativas inválidas.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        if not user.active or not user.is_active:
            return Response(
                {'error': 'La cuenta corporativa está desactivada.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        user.last_login_at = timezone.now()
        user.save(update_fields=['last_login_at'])
        refresh = RefreshToken.for_user(user)
        _log_audit(request, 'LOGIN', 'USUARIO', f'Inicio de sesión JWT en Django ({user.role.upper()}).', user)
        return Response({
            'accessToken': str(refresh.access_token),
            'refreshToken': str(refresh),
            'expiresIn': 3600,
            'user': NuamUserSerializer(user).data,
            'permissions': ROLE_PERMISSIONS.get(user.role, ROLE_PERMISSIONS['consultor']),
        })

    access_token = request.data.get('supabaseAccessToken')
    if not isinstance(access_token, str) or not access_token.strip():
        return Response(
            {'error': 'Debe ingresar email y password o supabaseAccessToken.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    supabase_client = get_supabase_client()
    if not supabase_client:
        return Response(
            {'error': 'La autenticación Supabase no está configurada en el servidor.'},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    try:
        auth_response = supabase_client.auth.get_user(access_token.strip())
    except AuthInvalidJwtError:
        return Response(
            {'error': 'La sesión de Supabase es inválida o expiró.'},
            status=status.HTTP_401_UNAUTHORIZED,
        )
    except AuthRetryableError:
        logger.exception('Supabase Auth is temporarily unavailable.')
        return Response(
            {'error': 'Supabase Auth no está disponible temporalmente.'},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
    except AuthApiError as exc:
        if exc.status in (400, 401, 403):
            return Response(
                {'error': 'La sesión de Supabase es inválida o expiró.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        logger.error('Supabase Auth token validation failed with status %s.', exc.status)
        return Response(
            {'error': 'No fue posible validar la cuenta con Supabase Auth.'},
            status=status.HTTP_502_BAD_GATEWAY,
        )
    except httpx.HTTPError:
        logger.exception('Network error while validating a Supabase Auth token.')
        return Response(
            {'error': 'No fue posible conectar con Supabase Auth.'},
            status=status.HTTP_502_BAD_GATEWAY,
        )

    auth_user = auth_response.user if auth_response else None
    if auth_user is None:
        return Response(
            {'error': 'Supabase no devolvió una cuenta válida.'},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    try:
        auth_uid = uuid.UUID(str(auth_user.id))
    except (AttributeError, TypeError, ValueError):
        return Response(
            {'error': 'Supabase devolvió un identificador de cuenta inválido.'},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    email = (getattr(auth_user, 'email', None) or '').strip().lower()
    if not email:
        return Response(
            {'error': 'La cuenta Supabase debe tener un correo electrónico.'},
            status=status.HTTP_403_FORBIDDEN,
        )

    user_metadata = getattr(auth_user, 'user_metadata', None)
    if not isinstance(user_metadata, dict):
        user_metadata = {}
    full_name = (
        user_metadata.get('full_name')
        or user_metadata.get('name')
        or email.partition('@')[0]
    )
    if not isinstance(full_name, str):
        full_name = email.partition('@')[0]
    full_name = full_name.strip()[:160] or email.partition('@')[0][:160]

    try:
        with transaction.atomic():
            user = NuamUser.objects.select_for_update().filter(auth_uid=auth_uid).first()
            if user is None:
                user = NuamUser.objects.select_for_update().filter(email__iexact=email).first()
                if user and user.auth_uid and user.auth_uid != auth_uid:
                    return Response(
                        {'error': 'La cuenta ya está vinculada a otra identidad.'},
                        status=status.HTTP_409_CONFLICT,
                    )
                if user:
                    user.auth_uid = auth_uid
                    user.save(update_fields=['auth_uid', 'updated_at'])
                else:
                    user = NuamUser.objects.create_user(
                        email=email,
                        password=None,
                        full_name=full_name,
                        role='consultor',
                        market='REGIONAL',
                        auth_uid=auth_uid,
                    )
    except IntegrityError:
        user = NuamUser.objects.filter(auth_uid=auth_uid).first()
        if user is None:
            return Response(
                {'error': 'No fue posible vincular la cuenta Supabase con NUAM.'},
                status=status.HTTP_409_CONFLICT,
            )

    if not user.active or not user.is_active:
        return Response(
            {'error': 'La cuenta corporativa está desactivada.'},
            status=status.HTTP_403_FORBIDDEN,
        )

    user.last_login_at = timezone.now()
    user.save(update_fields=['last_login_at'])
    refresh = RefreshToken.for_user(user)
    _log_audit(request, 'LOGIN', 'USUARIO', f'Inicio de sesión JWT en Django ({user.role.upper()}).', user)

    return Response({
        'accessToken': str(refresh.access_token),
        'refreshToken': str(refresh),
        'expiresIn': 3600,
        'user': NuamUserSerializer(user).data,
        'permissions': ROLE_PERMISSIONS.get(user.role, ROLE_PERMISSIONS['consultor']),
    })


@api_view(['POST'])
@permission_classes([AllowAny])
def portal_login_view(request):
    email = request.data.get('email')
    password = request.data.get('password')
    if not isinstance(email, str) or not isinstance(password, str) or not email.strip() or not password:
        return Response(
            {'error': 'Debe ingresar su correo institucional y contraseña.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    ensure_database_ready()
    hydrate_from_supabase()
    normalized_email = email.strip().lower()
    user = authenticate(request._request, username=normalized_email, password=password)
    if user is None:
        return Response(
            {'error': 'Credenciales corporativas inválidas.'},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    if not user.active or not user.is_active:
        return Response(
            {'error': 'La cuenta corporativa está desactivada.'},
            status=status.HTTP_403_FORBIDDEN,
        )

    django_login(request._request, user)
    if not request.data.get('remember', True):
        request._request.session.set_expiry(0)

    user.last_login_at = timezone.now()
    user.save(update_fields=['last_login_at'])
    refresh = RefreshToken.for_user(user)
    _log_audit(request, 'LOGIN', 'PORTAL_BACKEND', f'Inicio de sesión en portal Django ({user.role.upper()}).', user)

    return Response({
        'accessToken': str(refresh.access_token),
        'refreshToken': str(refresh),
        'expiresIn': 3600,
        'user': NuamUserSerializer(user).data,
        'permissions': ROLE_PERMISSIONS.get(user.role, ROLE_PERMISSIONS['consultor']),
    })


@api_view(['POST'])
@permission_classes([AllowAny])
def frontend_access_view(request):
    email = request.data.get('email')
    password = request.data.get('password')
    if not isinstance(email, str) or not isinstance(password, str) or not email.strip() or not password:
        return Response(
            {'error': 'Debe ingresar correo y contraseña.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    allowed_email = os.environ.get('NUAM_FRONTEND_ADMIN_EMAIL', 'admin@nuam.com').strip().lower()
    normalized_email = email.strip().lower()
    if normalized_email != allowed_email:
        return Response(
            {'error': 'Credenciales inválidas. Acceso denegado.'},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    ensure_database_ready()
    hydrate_from_supabase()
    user = authenticate(request._request, username=normalized_email, password=password)
    if user is None:
        return Response(
            {'error': 'Credenciales inválidas. Acceso denegado.'},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    if not user.active or not user.is_active:
        return Response(
            {'error': 'La cuenta autorizada está desactivada.'},
            status=status.HTTP_403_FORBIDDEN,
        )

    user.last_login_at = timezone.now()
    user.save(update_fields=['last_login_at'])
    refresh = RefreshToken.for_user(user)
    _log_audit(request, 'LOGIN', 'FRONTEND_GATE', 'Acceso autorizado al portal API Frontend.', user)

    return Response({
        'accessToken': str(refresh.access_token),
        'refreshToken': str(refresh),
        'expiresIn': 3600,
        'user': NuamUserSerializer(user).data,
        'permissions': ROLE_PERMISSIONS.get(user.role, ROLE_PERMISSIONS['admin']),
    })


@api_view(['GET'])
@authentication_classes([SessionAuthentication, JWTAuthentication])
@permission_classes([AllowAny])
def portal_session_view(request):
    user = getattr(request, 'user', None)
    if not user or not user.is_authenticated or not getattr(user, 'active', True):
        return Response({'authenticated': False})

    refresh = RefreshToken.for_user(user)
    return Response({
        'authenticated': True,
        'accessToken': str(refresh.access_token),
        'refreshToken': str(refresh),
        'expiresIn': 3600,
        'user': NuamUserSerializer(user).data,
        'permissions': ROLE_PERMISSIONS.get(user.role, ROLE_PERMISSIONS['consultor']),
    })


@api_view(['POST'])
@authentication_classes([SessionAuthentication, JWTAuthentication])
@permission_classes([AllowAny])
def portal_logout_view(request):
    user = getattr(request, 'user', None)
    if user and user.is_authenticated:
        _log_audit(request, 'LOGOUT', 'PORTAL_BACKEND', 'Cierre de sesión en portal Django.', user)
    django_logout(request._request)
    return Response({'ok': True})


@api_view(['POST'])
@permission_classes([AllowAny])
def refresh_view(request):
    token_str = request.data.get('refreshToken') or request.data.get('refresh')
    if not token_str:
        return Response({'error': 'refreshToken requerido.'}, status=status.HTTP_400_BAD_REQUEST)
    try:
        refresh = RefreshToken(token_str)
        user_id = refresh.get('user_id')
        user = NuamUser.objects.get(id=user_id, active=True)
        return Response({
            'accessToken': str(refresh.access_token),
            'refreshToken': str(refresh),
            'expiresIn': 3600,
            'user': NuamUserSerializer(user).data,
            'permissions': ROLE_PERMISSIONS.get(user.role, ROLE_PERMISSIONS['consultor']),
        })
    except Exception:
        return Response({'error': 'Token de refresco inválido o expirado.'}, status=status.HTTP_401_UNAUTHORIZED)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def logout_view(request):
    _log_audit(request, 'LOGOUT', 'USUARIO', 'Cierre de sesión JWT.')
    return Response({'ok': True})


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def me_view(request):
    return Response({
        'user': NuamUserSerializer(request.user).data,
        'permissions': ROLE_PERMISSIONS.get(request.user.role, ROLE_PERMISSIONS['consultor']),
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def roles_view(request):
    return Response(ROLE_CATALOG)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def dashboard_summary_view(request):
    hydrate_from_supabase()
    quals = TaxQualification.objects.all()
    total = quals.count()
    vigentes = quals.filter(estado='VIGENTE').count()
    borrador = quals.filter(estado='BORRADOR').count()
    presentadas = quals.filter(estado='PRESENTADO').count()
    cargas = Dj1948Batch.objects.count()
    total_monto = float(quals.aggregate(s=Sum('monto_bruto'))['s'] or 0)

    market_names = {'CL': 'Santiago (CL)', 'PE': 'Lima (PE)', 'CO': 'Colombia (CO)'}
    by_market = []
    for code, label in market_names.items():
        qs = quals.filter(mercado=code)
        by_market.append({
            'market': code,
            'label': label,
            'count': qs.count(),
            'montoTotal': float(qs.aggregate(s=Sum('monto_bruto'))['s'] or 0),
        })

    by_year = []
    for yr in (2023, 2024, 2025, 2026):
        qs = quals.filter(ejercicio=yr)
        by_year.append({
            'year': yr,
            'vigentes': qs.filter(estado='VIGENTE').count(),
            'borrador': qs.filter(estado='BORRADOR').count(),
            'presentadas': qs.filter(estado='PRESENTADO').count(),
        })

    return Response({
        'totalCalificaciones': total,
        'vigentes': vigentes,
        'borrador': borrador,
        'presentadas': presentadas,
        'cargasDj1948': cargas,
        'yoyGrowthPct': 20,
        'totalMontoBruto': total_monto,
        'byMarket': by_market,
        'byYear': by_year,
    })


@api_view(['GET'])
@permission_classes([AllowAny])
def dj1948_template_view(request):
    response = HttpResponse(content_type='text/csv; charset=utf-8')
    response['Content-Disposition'] = 'attachment; filename="plantilla_dj1948_nuam.csv"'
    writer = csv.writer(response, delimiter=';')
    writer.writerow([
        'EMISOR', 'RUT_EMISOR', 'MERCADO', 'EJERCICIO', 'TIPO_RENTA',
        'MONTO_BRUTO', 'FACTOR_8', 'FACTOR_10', 'FACTOR_15', 'ESTADO'
    ])
    writer.writerow([
        'Banco de Chile', '97.004.000-5', 'CL', 2024,
        'Dividendos Ordinarios DJ1948', 120000000, 0.273972, 0.145, 0.05, 'VIGENTE'
    ])
    return response


@api_view(['POST'])
@permission_classes([IsNuamOperatorOrAdmin])
def dj1948_present_view(request):
    year = int(request.data.get('year') or 2024)
    qs = TaxQualification.objects.filter(ejercicio=year, estado='VIGENTE')
    target_ids = list(qs.values_list('id', flat=True))
    count = len(target_ids)
    if count:
        qs.update(estado='PRESENTADO', updated_at=timezone.now())
        sync_queryset_to_supabase(TaxQualification.objects.filter(id__in=target_ids))
    folio = f'DJ1948-{year}-{str(timezone.now().timestamp()).replace(".", "")[-6:]}'
    _log_audit(request, 'PRESENTACION_DJ1948', 'DJ1948', f'Folio {folio} emitido ({count} registros).')
    return Response({'presentedCount': count, 'folio': folio})


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def realtime_report_view(request):
    summary_res = dashboard_summary_view(request._request)
    return Response({
        'summary': summary_res.data,
        'activeUsers': NuamUser.objects.filter(active=True).count(),
        'recentBatches': Dj1948BatchSerializer(Dj1948Batch.objects.all()[:5], many=True).data,
        'recentAudit': AuditLogSerializer(AuditLog.objects.all()[:10], many=True).data,
        'generatedAt': timezone.now().isoformat(),
    })


class UserViewSet(viewsets.ModelViewSet):
    queryset = NuamUser.objects.all()
    serializer_class = NuamUserSerializer
    permission_classes = [IsAuthenticated]

    def get_permissions(self):
        if self.action in ('create', 'update', 'partial_update', 'destroy'):
            return [IsNuamAdmin()]
        return [IsAuthenticated()]

    def list(self, request, *args, **kwargs):
        hydrate_from_supabase()
        return super().list(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        kwargs['partial'] = True
        return super().update(request, *args, **kwargs)

    def perform_create(self, serializer):
        user = serializer.save()
        _log_audit(self.request, 'CREAR_USUARIO', 'ADMIN_USUARIOS', f'Usuario creado: {user.email} ({user.role})')

    def perform_update(self, serializer):
        user = serializer.save()
        _log_audit(self.request, 'ACTUALIZAR_USUARIO', 'ADMIN_USUARIOS', f'Usuario actualizado: {user.email} ({user.role})')

    def perform_destroy(self, instance):
        email = instance.email
        instance.delete()
        _log_audit(self.request, 'ELIMINAR_USUARIO', 'ADMIN_USUARIOS', f'Usuario eliminado: {email}')


class TaxQualificationViewSet(viewsets.ModelViewSet):
    queryset = TaxQualification.objects.all()
    serializer_class = TaxQualificationSerializer
    permission_classes = [IsNuamOperatorOrAdmin]

    def get_permissions(self):
        if self.action == 'destroy':
            return [IsNuamAdmin()]
        return [IsNuamOperatorOrAdmin()]

    def list(self, request, *args, **kwargs):
        hydrate_from_supabase()
        return super().list(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        kwargs['partial'] = True
        return super().update(request, *args, **kwargs)

    def perform_create(self, serializer):
        obj = serializer.save(owner=self.request.user, created_by_name=self.request.user.full_name)
        _log_audit(self.request, 'CREAR_CALIFICACION', 'CALIFICACIONES', f'{obj.emisor} ({obj.mercado})')

    def perform_update(self, serializer):
        obj = serializer.save()
        _log_audit(self.request, 'ACTUALIZAR_CALIFICACION', 'CALIFICACIONES', f'{obj.emisor} -> {obj.estado}')

    def perform_destroy(self, instance):
        label = f'{instance.emisor} ({instance.mercado})'
        instance.delete()
        _log_audit(self.request, 'ELIMINAR_CALIFICACION', 'CALIFICACIONES', f'Eliminada: {label}')


def _normalize_header_key(raw: str) -> str:
    text = unicodedata.normalize('NFD', str(raw or ''))
    text = ''.join(ch for ch in text if unicodedata.category(ch) != 'Mn')
    text = re.sub(r'[^A-Z0-9]+', '_', text.upper()).strip('_')
    return text


def _parse_locale_number(raw: str, delimiter: str, default_value=None):
    cleaned = (raw or '').strip()
    if not cleaned:
        return (default_value if default_value is not None else 0.0, False)
    normalized = re.sub(r'[\$\s]+', '', cleaned)
    if delimiter != ',':
        if re.match(r'^-?\d{1,3}(\.\d{3})+$', normalized):
            normalized = normalized.replace('.', '')
        elif ',' in normalized and '.' not in normalized:
            normalized = normalized.replace(',', '.')
        elif ',' in normalized and '.' in normalized:
            if normalized.rfind(',') > normalized.rfind('.'):
                normalized = normalized.replace('.', '').replace(',', '.')
            else:
                normalized = normalized.replace(',', '')
    else:
        if re.match(r'^-?\d{1,3}(,\d{3})+$', normalized):
            normalized = normalized.replace(',', '')
    try:
        return (float(normalized), False)
    except ValueError:
        return (0.0, True)


def _validate_tax_id_by_market(market: str, raw_id: str):
    cleaned = (raw_id or '').strip().upper()
    if market == 'CL':
        compact = re.sub(r'[^0-9K]', '', cleaned)
        if len(compact) < 8 or len(compact) > 9:
            return False, 'RUT chileno debe contener 7-8 dígitos y dígito verificador.'
        body, dv = compact[:-1], compact[-1]
        total, mul = 0, 2
        for ch in reversed(body):
            total += int(ch) * mul
            mul = 2 if mul == 7 else mul + 1
        mod = 11 - (total % 11)
        expected = '0' if mod == 11 else ('K' if mod == 10 else str(mod))
        if dv != expected:
            return False, f'Dígito verificador inválido: se esperaba {expected}.'
        return True, ''
    if market == 'PE':
        digits = re.sub(r'\D', '', cleaned)
        if len(digits) == 11 and re.match(r'^(10|15|17|20)', digits):
            return True, ''
        return False, 'RUC peruano debe tener 11 dígitos e iniciar con 10, 15, 17 o 20.'
    compact_nit = re.sub(r'[^0-9]', '', cleaned)
    if 9 <= len(compact_nit) <= 10:
        return True, ''
    return False, 'NIT colombiano debe contener 9 a 10 dígitos numéricos.'


def _detect_csv_delimiter(lines: list[str]) -> str:
    sample = lines[:5]
    best, best_score = ';', -1
    for delim in (';', '\t', '|', ','):
        counts = [len(next(csv.reader([ln], delimiter=delim))) for ln in sample]
        max_cols = max(counts)
        if max_cols <= 1:
            continue
        min_cols = min(counts)
        score = max_cols * 2 + (10 if min_cols == max_cols else 0)
        if score > best_score:
            best_score = score
            best = delim
    return best if best_score > 0 else ';'


def _parse_and_validate_dj1948_csv(raw_content: str, default_ejercicio: int = 2024):
    cleaned = str(raw_content or '').lstrip('\ufeff')
    lines = [ln.strip() for ln in cleaned.splitlines() if ln.strip()]
    if not lines:
        return []
    delimiter = _detect_csv_delimiter(lines)
    first_cells = [c.strip() for c in next(csv.reader([lines[0]], delimiter=delimiter))]
    joined = '|'.join(_normalize_header_key(c) for c in first_cells)
    has_header = any(k in joined for k in ('EMISOR', 'RAZON_SOCIAL', 'RUT', 'MONTO', 'FACTOR'))
    data_lines = lines[1:] if has_header else lines

    col_idx = {
        'emisor': 0, 'rut': 1, 'mercado': 2, 'ejercicio': 3,
        'tipo_renta': 4, 'monto_bruto': 5, 'factor_8': 6,
        'factor_10': 7, 'factor_15': 8, 'estado': 9,
    }
    if has_header:
        for idx, cell in enumerate(first_cells):
            k = _normalize_header_key(cell)
            if k in ('EMISOR', 'RAZON_SOCIAL', 'ENTIDAD', 'NOMBRE_EMISOR'):
                col_idx['emisor'] = idx
            elif k in ('RUT_EMISOR', 'RUT', 'RUC', 'NIT', 'ID_TRIBUTARIO'):
                col_idx['rut'] = idx
            elif k in ('MERCADO', 'PLAZA', 'PAIS'):
                col_idx['mercado'] = idx
            elif k in ('EJERCICIO', 'ANO', 'ANIO', 'ANO_TRIBUTARIO'):
                col_idx['ejercicio'] = idx
            elif k in ('TIPO_RENTA', 'RENTA', 'CONCEPTO', 'TIPO_DE_RENTA'):
                col_idx['tipo_renta'] = idx
            elif k in ('MONTO_BRUTO', 'MONTO', 'MONTO_DIVIDENDO', 'DIVIDENDO'):
                col_idx['monto_bruto'] = idx
            elif k in ('FACTOR_8', 'F8', 'FACTOR8'):
                col_idx['factor_8'] = idx
            elif k in ('FACTOR_10', 'F10', 'FACTOR10'):
                col_idx['factor_10'] = idx
            elif k in ('FACTOR_15', 'F15', 'FACTOR15'):
                col_idx['factor_15'] = idx
            elif k in ('ESTADO', 'STATUS'):
                col_idx['estado'] = idx

    parsed_rows = []
    for idx, row_text in enumerate(data_lines):
        parts = [p.strip() for p in next(csv.reader([row_text], delimiter=delimiter))]
        line_number = idx + (2 if has_header else 1)

        def get_col(key: str) -> str:
            pos = col_idx[key]
            return parts[pos].strip() if pos < len(parts) else ''

        emisor = get_col('emisor')
        rut_emisor = get_col('rut')
        raw_mkt = unicodedata.normalize('NFD', get_col('mercado'))
        raw_mkt = ''.join(ch for ch in raw_mkt if unicodedata.category(ch) != 'Mn').upper()
        if not raw_mkt or raw_mkt in ('CL', 'CHILE', 'SANTIAGO', 'BCS'):
            mercado = 'CL'
        elif raw_mkt in ('PE', 'PERU', 'LIMA', 'BVL'):
            mercado = 'PE'
        elif raw_mkt in ('CO', 'COLOMBIA', 'BOGOTA', 'BVC'):
            mercado = 'CO'
        else:
            mercado = raw_mkt

        raw_year = get_col('ejercicio')
        row_ejercicio = int(raw_year) if raw_year.isdigit() else default_ejercicio
        tipo_renta = get_col('tipo_renta') or 'Dividendos Ordinarios DJ1948'

        monto_bruto, monto_bad = _parse_locale_number(get_col('monto_bruto'), delimiter)
        f8, f8_bad = _parse_locale_number(get_col('factor_8'), delimiter, 0.0)
        f10, f10_bad = _parse_locale_number(get_col('factor_10'), delimiter, 0.0)
        f15, f15_bad = _parse_locale_number(get_col('factor_15'), delimiter, 0.0)

        raw_status = get_col('estado').upper()
        status_invalid = False
        if not raw_status or raw_status in ('VIGENTE', 'ACTIVO', 'APROBADO'):
            estado = 'VIGENTE'
        elif raw_status in ('BORRADOR', 'PENDIENTE'):
            estado = 'BORRADOR'
        elif raw_status in ('PRESENTADO', 'ENVIADO'):
            estado = 'PRESENTADO'
        else:
            estado = 'BORRADOR'
            status_invalid = True

        errors = []
        if len(parts) < 6:
            errors.append(f'Columnas insuficientes ({len(parts)} detectadas; se requieren al menos 6)')
        if not emisor:
            errors.append('Emisor vacío')
        if mercado not in ('CL', 'PE', 'CO'):
            errors.append('Mercado inválido (use CL, PE o CO)')
        if raw_year and (not raw_year.isdigit() or row_ejercicio < 2000 or row_ejercicio > 2100):
            errors.append(f'Ejercicio inválido ({raw_year})')
        if monto_bad:
            errors.append('Monto bruto no numérico')
        elif monto_bruto <= 0:
            errors.append('Monto bruto debe ser mayor a 0')
        if f8_bad or f10_bad or f15_bad:
            errors.append('Factores 8/10/15 deben ser numéricos')
        if f8 < 0 or f10 < 0 or f15 < 0:
            errors.append('Factores negativos no permitidos')
        factor_sum = round(f8 + f10 + f15, 6)
        if factor_sum > 1.0:
            errors.append(f'Suma de factores ({factor_sum:.6f}) excede 1.000000')
        if status_invalid:
            errors.append(f'Estado inválido ({raw_status})')
        if mercado in ('CL', 'PE', 'CO'):
            id_ok, id_msg = _validate_tax_id_by_market(mercado, rut_emisor)
            if not id_ok:
                errors.append(id_msg)

        parsed_rows.append({
            'lineNumber': line_number,
            'emisor': emisor or 'Sin nombre',
            'rutEmisor': rut_emisor or '—',
            'mercado': mercado,
            'ejercicio': row_ejercicio,
            'tipoRenta': tipo_renta,
            'montoBruto': monto_bruto,
            'factor8': f8,
            'factor10': f10,
            'factor15': f15,
            'factorSum': factor_sum,
            'estado': estado,
            'valid': len(errors) == 0,
            'errors': errors,
        })
    return parsed_rows


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def dj1948_validate_preview_view(request):
    content = str(request.data.get('content') or '')
    default_year = int(request.data.get('ejercicio') or 2024)
    rows = _parse_and_validate_dj1948_csv(content, default_year)
    return Response({
        'totalRows': len(rows),
        'validRows': sum(1 for r in rows if r['valid']),
        'invalidRows': sum(1 for r in rows if not r['valid']),
        'rows': rows,
    })


class Dj1948BatchViewSet(viewsets.ModelViewSet):
    queryset = Dj1948Batch.objects.all()
    serializer_class = Dj1948BatchSerializer
    permission_classes = [IsNuamOperatorOrAdmin]

    def get_permissions(self):
        if self.action == 'destroy':
            return [IsNuamAdmin()]
        return [IsNuamOperatorOrAdmin()]

    def list(self, request, *args, **kwargs):
        hydrate_from_supabase()
        return super().list(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        kwargs['partial'] = True
        return super().update(request, *args, **kwargs)

    @action(detail=False, methods=['post'], url_path='upload')
    def upload(self, request):
        file_name = request.data.get('fileName') or 'DJ1948_CARGA.csv'
        ejercicio = int(request.data.get('ejercicio') or 2024)
        process_type = request.data.get('processType') or 'Declaración Jurada 1948'
        content = request.data.get('content') or ''

        parsed_rows = _parse_and_validate_dj1948_csv(content, ejercicio)
        if not parsed_rows:
            return Response(
                {'error': 'El archivo seleccionado no contiene filas de datos procesables.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        success_count = 0
        error_count = 0
        details = []

        for row in parsed_rows:
            details.append({
                'lineNumber': row['lineNumber'],
                'emisor': row['emisor'],
                'rutEmisor': row['rutEmisor'],
                'mercado': row['mercado'],
                'ejercicio': row['ejercicio'],
                'tipoRenta': row['tipoRenta'],
                'montoBruto': row['montoBruto'],
                'factor8': row['factor8'],
                'factor10': row['factor10'],
                'factor15': row['factor15'],
                'estado': row['estado'],
                'valid': row['valid'],
                'errors': row['errors'],
            })
            if row['valid']:
                try:
                    TaxQualification.objects.create(
                        emisor=row['emisor'],
                        rut_emisor=row['rutEmisor'],
                        mercado=row['mercado'],
                        ejercicio=row['ejercicio'],
                        tipo_renta=row['tipoRenta'],
                        monto_bruto=row['montoBruto'],
                        factor_8=row['factor8'],
                        factor_10=row['factor10'],
                        factor_15=row['factor15'],
                        estado=row['estado'],
                        owner=request.user,
                        created_by_name=request.user.full_name,
                    )
                    success_count += 1
                except Exception as exc:
                    row['valid'] = False
                    row['errors'].append(str(exc))
                    error_count += 1
            else:
                error_count += 1

        next_id = (Dj1948Batch.objects.count() or 0) + 1
        batch = Dj1948Batch.objects.create(
            display_id=next_id,
            file_name=file_name,
            ejercicio=ejercicio,
            process_type=process_type,
            processed_count=success_count + error_count,
            success_count=success_count,
            error_count=error_count,
            estado='EXITOSO' if error_count == 0 else 'CON_ERRORES',
            owner=request.user,
            uploaded_by_name=request.user.full_name,
        )
        _log_audit(request, 'CARGA_MASIVA', 'CARGA_ARCHIVO', f'{file_name} ({success_count} exitosos, {error_count} errores)')
        payload = dict(Dj1948BatchSerializer(batch).data)
        payload['details'] = details
        return Response(payload, status=status.HTTP_201_CREATED)

    def perform_destroy(self, instance):
        name = instance.file_name
        instance.delete()
        _log_audit(self.request, 'ELIMINAR_LOTE_DJ1948', 'CARGA_ARCHIVO', f'Lote eliminado: {name}')


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AuditLog.objects.all()
    serializer_class = AuditLogSerializer
    permission_classes = [IsAuthenticated]

    def list(self, request, *args, **kwargs):
        hydrate_from_supabase()
        return super().list(request, *args, **kwargs)
