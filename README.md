# NUAM Plataforma Tributaria — Mercado Integrado Regional

Plataforma corporativa full-stack para la gestión de calificaciones tributarias, carga masiva **DJ1948**, validación algorítmica de identificadores fiscales (**RUT Módulo 11 CL / RUC SUNAT PE / NIT DIAN CO**), conversión multi-moneda FX, detección de anomalías normativas y bitácora criptográfica **SHA-256** para el Mercado Integrado **NUAM (Santiago · Lima · Bogotá)**.

---

## 1. Arquitectura General y Stack Tecnológico

| Capa | Tecnologías y Versiones | Responsabilidad |
|---|---|---|
| **Frontend SPA** | React 19, TypeScript 7, Vite 8.3, Tailwind CSS 4.3, Framer Motion (`motion` ^12.23), Lucide React (`^0.546`), `@supabase/supabase-js` (`^2.119`) | Interfaz corporativa con paleta de 6 colores (*Oro Rosa, Azul Galaxia, Celeste, Rojo Carmesí, Gris Claro y Negro Grafito*), modo oscuro/claro, 8 módulos operativos y puerta de autenticación JWT/Supabase. |
| **API Gateway / Dev SSR** | Node.js 22+, Express 5.3, `tsx` (`^4.23`), Vite Middlewares | Servidor unificado en puerto `3000` con 30+ endpoints REST, contrato **OpenAPI 3.0.3**, motor FX, validador RUT/RUC/NIT, escáner de anomalías, Merkle audit verifier, API Keys, Webhooks y portal HTML SSR (`/backend-portal`). |
| **Backend Producción & Admin** | Python 3.12, Django 5.1, Django REST Framework 3.15, SimpleJWT 5.3, `django-cors-headers`, WhiteNoise, Gunicorn, `psycopg2-binary`, `dj-database-url` | Motor ORM transaccional, Django Admin corporativo (`/admin/`), portal SSR (`/backend-portal`), autenticación híbrida JWT + Sesión + Supabase, señales de sincronización en tiempo real (`signals.py`) e hidratación en arranque en frío. |
| **Base de Datos & Realtime** | PostgreSQL en **Supabase** + **Supabase Auth** + **Supabase PostgREST** + **Supabase Realtime** | Esquema normalizado (1FN–3FN) con UUID PKs, Decimal precisión `(16,2)` / `(10,6)`, 8 índices B-tree/compuestos, políticas **Row Level Security (RLS)** por rol y publicación en vivo `supabase_realtime`. |
| **Despliegue & Serverless** | **Vercel** (`vercel.json`, `@vercel/node` / Python WSGI) + **GitHub** (`luisduran01/nuam`) | Rewrites SPA (`/((?!api/).*) -> /index.html`), función serverless `/api/auth/frontend-access.ts`, runtime WSGI Django (`django_backend/vercel.json`) y control de versiones colaborativo. |
| **APIs Externas** | **Groq Cloud API** (`groq` SDK, modelo `openai/gpt-oss-20b`), **Google Fonts CDN** | Asistente tributario IA con throttling (`10/hour`), alcance por mercado del usuario y enmascaramiento estricto de PII (`rut_emisor`). |

---

## 2. Estructura del Repositorio

```text
nuam/
├── api/auth/frontend-access.ts     # Función Serverless Vercel (scrypt + HMAC-SHA256)
├── django_backend/                 # Backend productivo Python/Django 5.1 + DRF + SimpleJWT
│   ├── core/
│   │   ├── models.py               # NuamUser, TaxQualification, Dj1948Batch, AuditLog + Meta.indexes
│   │   ├── migrations/             # 0001_initial, 0002_alter_nuamuser_role, 0003_database_indexes
│   │   ├── signals.py              # Sincronización post_save / post_delete hacia Supabase REST
│   │   ├── supabase_client.py      # Cliente PostgREST + hidratación automática en arranque frío
│   │   ├── bootstrap.py            # Auto-migración segura (MigrationExecutor) + seed inicial
│   │   ├── middleware.py           # EnsureDatabaseReadyMiddleware
│   │   ├── serializers.py          # Validación DRF, sumas de factores y unicidad de email
│   │   ├── permissions.py          # IsNuamAdmin, IsNuamOperatorOrAdmin
│   │   ├── views.py                # ViewSets REST, DJ1948 parser, reportes y Groq AI
│   │   └── tests.py                # Pruebas unitarias e integración Django APITestCase
│   ├── nuam_project/settings.py    # Descubrimiento multi-env PostgreSQL + PgBouncer + JWT + CORS
│   ├── requirements.txt            # Dependencias Python fijadas
│   ├── vercel.json                 # Configuración runtime Python Serverless
│   └── README.md                   # Guía detallada paso a paso del backend Django
├── scripts/
│   ├── run_evaluation_tests.ts     # Suite automatizada End-to-End (Auth, RBAC, CRUD, FX, CSV, Merkle)
│   └── generate_evaluation_docx.ts # Generador programático del informe Evaluación 3 (.docx)
├── src/
│   ├── components/                 # AppShell, DashboardView, QualificationsView, Dj1948View,
│   │                               # RealtimeReportsView, GovernanceCenterView, UsersAdminView,
│   │                               # AssistantView, ApiHubView, FrontendLoginGate, QualificationModal
│   ├── lib/                        # api.ts (cliente tipado + auto-refresh), supabase.ts
│   ├── types/nuam.ts               # Contratos TypeScript compartidos
│   └── index.css                   # Tokens Tailwind v4 de la paleta corporativa de 6 colores
├── supabase/schema.sql             # RLS Policies, Realtime Publication e Índices B-Tree PostgreSQL
├── server.ts                       # Servidor unificado Express 5 + Vite Middleware (puerto 3000)
├── serverFeatures.ts               # Endpoints extendidos (RUT/RUC/NIT, FX, Webhooks, API Keys, OpenAPI)
├── serverPortal.ts                 # Renderizador HTML SSR de /backend-portal
├── vercel.json                     # Configuración de build Vite y enrutamiento SPA/API en Vercel
└── .env.example                    # Plantilla segura de variables de entorno (sin secretos)
```

---

## 3. Configuración del Entorno Paso a Paso

### 3.1 Requisitos Previos
- **Node.js** `>= 20.x` y **npm** `>= 10.x`
- **Python** `>= 3.11` (para ejecutar el backend Django de forma independiente)
- Proyecto en **Supabase** (para PostgreSQL administrado, Auth y Realtime)

### 3.2 Variables de Entorno (`.env`)
Copie la plantilla y complete únicamente sus credenciales en entorno local o en el panel de **Vercel Environment Variables** (nunca publique `.env` en GitHub):

```bash
cp .env.example .env
```

Variables principales:
- `PORT=3000`
- `NUAM_FRONTEND_ADMIN_EMAIL=admin@nuam.com`
- `NUAM_SEED_PASSWORD=<clave_inicial_segura>`
- `NUAM_JWT_SECRET=<secreto_hmac_256_bits>`
- `VITE_SUPABASE_URL` / `SUPABASE_URL` — URL del proyecto Supabase
- `VITE_SUPABASE_ANON_KEY` — Llave pública anónima (frontend)
- `SUPABASE_SERVICE_ROLE_KEY` — Llave de servicio (exclusiva del servidor, nunca expuesta al navegador)
- `SUPABASE_DB_URL` — Cadena PostgreSQL (`postgres://...` en puerto `6543` PgBouncer o `5432` directo)
- `GROQ_API_KEY` — Llave privada de Groq Cloud (solo servidor)
- `GROQ_MODEL=openai/gpt-oss-20b`

### 3.3 Ejecución Local (Frontend + API Gateway Puerto 3000)
```bash
npm install
npm run dev
```
Accesos locales disponibles inmediatamente:
- **Aplicación Corporativa SPA**: `http://127.0.0.1:3000/`
- **Backend Web Portal SSR**: `http://127.0.0.1:3000/backend-portal`
- **Contrato OpenAPI 3.0.3**: `http://127.0.0.1:3000/api/openapi.json`
- **Health Check**: `http://127.0.0.1:3000/api/health`

### 3.4 Verificación de Compilación, Tipado y Pruebas Automatizadas
```bash
npm run lint    # Validación estática TypeScript (tsc --noEmit)
npm run build   # Bundle de producción Vite en dist/
npm test        # Suite automatizada E2E contra el servidor en puerto 3000
```

Para la configuración completa del motor **Python / Django / PostgreSQL / Supabase**, consulte [`django_backend/README.md`](./django_backend/README.md).

---

## 4. Roles RBAC y Flujo de Trabajo Colaborativo (GitHub)
El sistema implementa control de acceso basado en 4 roles (`admin`, `operador`, `consultor`, `cliente`) aplicados tanto en interfaz como en permisos de servidor DRF, Express y políticas RLS de PostgreSQL.

Convención de trabajo en equipo sobre `github.com/luisduran01/nuam`:
1. Ramas principales: `main` (producción Vercel), `develop` (integración) y ramas por funcionalidad `feat/*` o corrección `fix/*`.
2. Todo cambio debe validar `npm run lint`, `npm run build` y `python manage.py test` antes de fusionar mediante Pull Request.
3. Las credenciales se mantienen estrictamente fuera del control de versiones mediante `.gitignore` y `.env.example`.
