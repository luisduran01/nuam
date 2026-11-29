import os
from datetime import timedelta
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse
import dj_database_url
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent

IS_VERCEL = os.environ.get('VERCEL') == '1'
DEBUG_DEFAULT = 'False' if IS_VERCEL else 'True'
DEBUG = os.environ.get('DJANGO_DEBUG', DEBUG_DEFAULT).lower() == 'true'
SECRET_KEY = os.environ.get('DJANGO_SECRET_KEY', '').strip()
if not SECRET_KEY:
    SECRET_KEY = 'nuam-production-secret-key-fallback-2026-regional-exchange'

ALLOWED_HOSTS = [
    host.strip()
    for host in os.environ.get(
        'DJANGO_ALLOWED_HOSTS', 'localhost,127.0.0.1,.vercel.app'
    ).split(',')
    if host.strip()
]

INSTALLED_APPS = [
    'core',
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'corsheaders',
    'rest_framework',
    'rest_framework_simplejwt',
]

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'core.middleware.EnsureDatabaseReadyMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'nuam_project.urls'
WSGI_APPLICATION = 'nuam_project.wsgi.application'
AUTH_USER_MODEL = 'core.NuamUser'

SUPABASE_URL = os.environ.get('SUPABASE_URL', '').strip()
SUPABASE_SERVICE_ROLE_KEY = os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '').strip()


def _resolve_raw_db_url() -> str:
    for env_key in (
        'SUPABASE_DB_URL',
        'DATABASE_URL',
        'POSTGRES_URL_NON_POOLING',
        'POSTGRES_URL',
        'POSTGRES_PRISMA_URL',
    ):
        val = (os.environ.get(env_key) or '').strip()
        if val:
            return val
    pg_host = (os.environ.get('PGHOST') or '').strip()
    pg_user = (os.environ.get('PGUSER') or '').strip()
    pg_password = (os.environ.get('PGPASSWORD') or '').strip()
    pg_db = (os.environ.get('PGDATABASE') or 'postgres').strip()
    pg_port = (os.environ.get('PGPORT') or '5432').strip()
    if pg_host and pg_user:
        return f'postgresql://{pg_user}:{pg_password}@{pg_host}:{pg_port}/{pg_db}'
    return ''


RAW_DB_URL = _resolve_raw_db_url()


def _sanitize_db_url(raw_url: str) -> str:
    if not raw_url:
        return ''
    try:
        parsed = urlparse(raw_url)
        if parsed.scheme.startswith('postgres'):
            qs = parse_qs(parsed.query, keep_blank_values=True)
            # pgbouncer=true / supa / connection_limit rompen psycopg2
            qs.pop('pgbouncer', None)
            qs.pop('connection_limit', None)
            qs.pop('supa', None)
            clean_query = urlencode(qs, doseq=True)
            return urlunparse(parsed._replace(query=clean_query))
    except Exception:
        pass
    return raw_url


SUPABASE_DB_URL = _sanitize_db_url(RAW_DB_URL)


def _postgres_probe_ok(db_cfg: dict) -> bool:
    try:
        import psycopg2

        opts = db_cfg.get('OPTIONS', {})
        host = db_cfg.get('HOST') or 'localhost'
        default_ssl = 'disable' if host in ('localhost', '127.0.0.1') else 'require'
        conn = psycopg2.connect(
            dbname=db_cfg.get('NAME') or 'postgres',
            user=db_cfg.get('USER') or 'postgres',
            password=db_cfg.get('PASSWORD') or '',
            host=host,
            port=int(db_cfg.get('PORT') or 5432),
            sslmode=opts.get('sslmode', default_ssl),
            connect_timeout=5,
        )
        conn.close()
        return True
    except Exception:
        return False


_use_postgres = False
if SUPABASE_DB_URL:
    database_options = {'conn_max_age': 0 if IS_VERCEL else 60}
    if SUPABASE_DB_URL.lower().startswith(('postgres://', 'postgresql://')):
        parsed_host = urlparse(SUPABASE_DB_URL).hostname or ''
        if parsed_host not in ('localhost', '127.0.0.1'):
            database_options['ssl_require'] = True
    _parsed_db = dj_database_url.parse(
        SUPABASE_DB_URL,
        **database_options,
    )
    if SUPABASE_DB_URL.lower().startswith(('postgres://', 'postgresql://')):
        # Requerido para Supabase Transaction Pooler (PgBouncer puerto 6543)
        _parsed_db['DISABLE_SERVER_SIDE_CURSORS'] = True
        _parsed_db.setdefault('OPTIONS', {})
        _parsed_db['OPTIONS'].setdefault('connect_timeout', 5)
    if not IS_VERCEL or _postgres_probe_ok(_parsed_db):
        DATABASES = {'default': _parsed_db}
        _use_postgres = True

if not _use_postgres:
    # En Vercel /var/task es de solo lectura: usar /tmp para SQLite (sincronizado con Supabase REST si está configurado)
    sqlite_path = Path('/tmp/nuam_db.sqlite3') if IS_VERCEL else (BASE_DIR / 'db.sqlite3')
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': sqlite_path,
        }
    }

if IS_VERCEL:
    # Sesiones en cookies firmadas evitan fallos en /admin por tabla django_session o múltiples instancias serverless
    SESSION_ENGINE = 'django.contrib.sessions.backends.signed_cookies'

REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
        'rest_framework.authentication.SessionAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
    'DEFAULT_THROTTLE_RATES': {
        'assistant': '10/hour',
    },
}

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(hours=1),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ALGORITHM': 'HS256',
    'AUTH_HEADER_TYPES': ('Bearer',),
}

CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.environ.get(
        'CORS_ALLOWED_ORIGINS',
        'https://nuam-t7hs.vercel.app,https://nuam-i62n.vercel.app,http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000',
    ).split(',')
    if origin.strip()
]
CORS_ALLOW_ALL_ORIGINS = False
CSRF_TRUSTED_ORIGINS = [
    origin.strip()
    for origin in os.environ.get(
        'CSRF_TRUSTED_ORIGINS',
        'https://nuam-t7hs.vercel.app,https://nuam-i62n.vercel.app,https://nuam.vercel.app,https://*.vercel.app',
    ).split(',')
    if origin.strip()
]

CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
        'LOCATION': 'nuam-cache',
    }
}

STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
WHITENOISE_USE_FINDERS = True
STORAGES = {
    'default': {
        'BACKEND': 'django.core.files.storage.FileSystemStorage',
    },
    'staticfiles': {
        'BACKEND': 'django.contrib.staticfiles.storage.StaticFilesStorage',
    },
}
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SECURE_SSL_REDIRECT = True
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
