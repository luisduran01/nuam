# NUAM Plataforma Tributaria

Frontend React/Vite para la plataforma tributaria NUAM. La API de producción es
Python/Django REST Framework; PostgreSQL se aloja en Supabase y el asistente de IA
usa Groq desde el backend. No se envían credenciales de servidor al navegador.

## Desarrollo local

1. Configura el backend Django y Supabase siguiendo [`django_backend/README.md`](./django_backend/README.md).
2. Copia `.env.example` a `.env.local` y define:
   - `VITE_API_URL`: URL del backend Django (por ejemplo `http://127.0.0.1:8000`).
   - `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`: valores públicos de Supabase.
3. Instala y ejecuta el frontend:

   ```bash
   bun install
   bun run dev
   ```

## Despliegue en Vercel

Se usan dos proyectos Vercel para mantener el frontend estático y la API Python
independientes:

1. **API Django**: crea un proyecto Vercel con Root Directory `nuam/django_backend`
   (o `django_backend` si `nuam` ya es la raíz del repositorio). En **Settings >
   Environment Variables**, configura las variables del backend descritas en
   `django_backend/.env.example`. En particular, `SUPABASE_DB_URL` debe contener
   la cadena de conexión PostgreSQL de Supabase (no la URL HTTP de Supabase);
   también configura `DJANGO_SECRET_KEY` y deja `DJANGO_DEBUG=False`. Añádelas al
   entorno al que vas a desplegar (Production y/o Preview) y vuelve a desplegar.
   Si falta `SUPABASE_DB_URL` o `DATABASE_URL`, Django detiene el build.
2. **Frontend**: crea otro proyecto Vercel con Root Directory `nuam`. Configura
   `VITE_API_URL` con la URL pública del proyecto Django y agrega las dos variables
   públicas de Supabase. Vercel compila React/Vite usando `vercel.json`.
3. Agrega el dominio del frontend a `CORS_ALLOWED_ORIGINS` y
   `CSRF_TRUSTED_ORIGINS` en el proyecto Django.

Supabase y Groq ofrecen niveles gratuitos sujetos a límites que pueden cambiar.
Consulta [`django_backend/README.md`](./django_backend/README.md) para migraciones,
configuración de claves y el endpoint del asistente tributario.
