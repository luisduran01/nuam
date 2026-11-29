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