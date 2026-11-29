# NUAM Backend — Python 3 · Django 5.1 · DRF · SimpleJWT · Supabase PostgreSQL

Motor backend corporativo de **NUAM Plataforma Tributaria**. Provee persistencia transaccional en PostgreSQL (Supabase), API REST autenticada con **JWT + Sesión + Supabase Access Token**, sincronización bidireccional en tiempo real, consola de administración personalizada (`/admin/`), portal web SSR (`/backend-portal`) y asistente IA con **Groq Cloud**.

---

## 1. Arquitectura de Módulos (`django_backend/`)

- `nuam_project/settings.py`: Descubrimiento automático multi-entorno de PostgreSQL (`SUPABASE_DB_URL`, `DATABASE_URL`, `POSTGRES_URL_NON_POOLING`, `POSTGRES_URL`, `POSTGRES_PRISMA_URL` y variables `PG*`), sanitización de parámetros PgBouncer (`pgbouncer=true`, `connection_limit`), configuración JWT (`SimpleJWT` 60 min / 7 días), CORS/CSRF y seguridad HTTP (`SSLRedirect`, `HSTS`, `HttpOnly`, `SameSite`).
- `core/models.py`: 4 modelos normalizados en **3FN** con UUID PKs, llaves foráneas `ON DELETE SET NULL`, precisión decimal bancaria `(16,2)` / `(10,6)` e **índices compuestos B-tree explícitos** (`idx_user_role_mkt_act`, `idx_qual_mkt_yr_st`, `idx_qual_rut_mkt`, `idx_qual_updated`, `idx_dj_yr_st`, `idx_dj_created`, `idx_audit_mod_act`, `idx_audit_created`).
- `core/migrations/`:
  - `0001_initial.py`: Creación de tablas `nuam_users`, `tax_qualifications`, `dj1948_batches`, `audit_logs`.
  - `0002_alter_nuamuser_role.py`: Incorporación del rol `cliente`.
  - `0003_database_indexes.py`: Creación de los 8 índices de rendimiento en PostgreSQL/SQLite.
- `core/signals.py` & `core/supabase_client.py`: Señales `post_save` y `post_delete` que replican cambios inmediatamente hacia Supabase PostgREST (`SUPABASE_SERVICE_ROLE_KEY`), además de hidratación automática (`hydrate_from_supabase`) ante arranques en frío sin pérdida de registros.
- `core/bootstrap.py` & `core/middleware.py`: `EnsureDatabaseReadyMiddleware` verifica migraciones pendientes mediante `MigrationExecutor` en ambientes serverless (Vercel) y asegura la existencia de los usuarios semilla y registros iniciales de forma idempotente.
- `core/serializers.py` & `core/permissions.py`: Validación estricta de suma de factores (`factor_8 + factor_10 + factor_15 <= 1.0`), normalización de correos en minúsculas, soporte para actualizaciones parciales (`PUT` con `partial=True`) y permisos `IsNuamAdmin` / `IsNuamOperatorOrAdmin`.
- `core/views.py` & `core/urls.py`: Endpoints DRF con `DefaultRouter(trailing_slash='/?')`, parser tolerante para cargas masivas **DJ1948** (`.csv`/`.txt` con separador `;` o `,`), presentación oficial con folio único y throttling del asistente IA (`10/hour`).

---

## 2. Instalación y Configuración Paso a Paso

### 2.1 Crear entorno virtual e instalar dependencias
```bash
cd django_backend
python3 -m venv .venv
source .venv/bin/activate      # En Windows: .venv\Scripts\activate
pip install --upgrade pip
pip install -r requirements.txt
```

### 2.2 Configurar variables de entorno
Cree un archivo `.env` en la raíz del proyecto (o en `django_backend/.env`) basado en `../.env.example`:

```env
SECRET_KEY=tu_clave_secreta_django_segura
DEBUG=True
SUPABASE_DB_URL=postgresql://postgres.<ref>:<password>@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?sslmode=require
SUPABASE_URL=https://<ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service_role_key>
NUAM_SEED_PASSWORD=nuam2026
GROQ_API_KEY=<opcional_groq_api_key>
GROQ_MODEL=openai/gpt-oss-20b
```

> **Nota sobre Supabase PgBouncer (puerto `6543` vs `5432`)**: `settings.py` detecta automáticamente puertos de pooling (`6543`) y habilita `DISABLE_SERVER_SIDE_CURSORS = True` con `CONN_MAX_AGE = 0` para evitar errores de prepared statements en Vercel/Serverless. Para migraciones pesadas desde CLI local puede utilizarse la URL directa (`POSTGRES_URL_NON_POOLING` en puerto `5432`).

### 2.3 Aplicar migraciones y Políticas RLS en Supabase
```bash
python manage.py migrate
python manage.py collectstatic --noinput
```
Luego, ejecute el contenido de [`../supabase/schema.sql`](../supabase/schema.sql) en el **SQL Editor** de Supabase para activar **Row Level Security (RLS)**, publicación **Realtime** e índices complementarios.

### 2.4 Ejecutar el servidor Django localmente
```bash
python manage.py runserver 0.0.0.0:8000
```
- **Portal Web Backend**: `http://127.0.0.1:8000/`
- **Panel Administrativo Django**: `http://127.0.0.1:8000/admin/`
- **API Health Check**: `http://127.0.0.1:8000/api/health`

---

## 3. Ejecución de Pruebas Automatizadas Django

La suite `core/tests.py` valida renderizado del portal, autenticación `/api/auth/login`, permisos RBAC (`admin`, `operador`, `consultor`, `cliente`), creación/edición parcial (`PUT`) de usuarios y calificaciones, rechazo de usuarios inactivos y enmascaramiento de PII en `/api/ai/assistant`:

```bash
python manage.py test core --verbosity=2
```

Para verificar sintaxis sin ejecutar migraciones:
```bash
python3 -m py_compile nuam_project/*.py core/*.py core/migrations/*.py
```

---

## 4. Despliegue Serverless en Vercel (`django_backend/vercel.json`)

El archivo `django_backend/vercel.json` configura el runtime Python WSGI (`nuam_project/wsgi.py` con `maxDuration: 10`). En producción Vercel (`VERCEL=1`), WhiteNoise sirve los estáticos compilados y `EnsureDatabaseReadyMiddleware` garantiza que la base PostgreSQL esté migrada e hidratada antes del primer request.
