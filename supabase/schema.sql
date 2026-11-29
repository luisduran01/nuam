-- Ejecutar después de `python manage.py migrate`.
-- Django mantiene el esquema; este archivo configura RLS y Realtime en Supabase.

alter table public.nuam_users enable row level security;
alter table public.tax_qualifications enable row level security;
alter table public.dj1948_batches enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists "Usuarios autenticados leen su perfil o admin lee todos" on public.nuam_users;
create policy "Usuarios autenticados leen su perfil o admin lee todos"
  on public.nuam_users for select
  to authenticated
  using (auth.uid() = auth_uid or exists (
    select 1 from public.nuam_users u where u.auth_uid = auth.uid() and u.role = 'admin'
  ));

drop policy if exists "Solo admin gestiona usuarios" on public.nuam_users;
create policy "Solo admin gestiona usuarios"
  on public.nuam_users for all
  to authenticated
  using (exists (
    select 1 from public.nuam_users u where u.auth_uid = auth.uid() and u.role = 'admin'
  ))
  with check (exists (
    select 1 from public.nuam_users u where u.auth_uid = auth.uid() and u.role = 'admin'
  ));

drop policy if exists "Usuarios autenticados leen calificaciones" on public.tax_qualifications;
create policy "Usuarios autenticados leen calificaciones"
  on public.tax_qualifications for select
  to authenticated
  using (true);

drop policy if exists "Admin y Operador crean/actualizan calificaciones" on public.tax_qualifications;
create policy "Admin y Operador crean/actualizan calificaciones"
  on public.tax_qualifications for insert
  to authenticated
  with check (exists (
    select 1 from public.nuam_users u where u.auth_uid = auth.uid() and u.role in ('admin', 'operador')
  ));

drop policy if exists "Admin y Operador editan calificaciones" on public.tax_qualifications;
create policy "Admin y Operador editan calificaciones"
  on public.tax_qualifications for update
  to authenticated
  using (exists (
    select 1 from public.nuam_users u where u.auth_uid = auth.uid() and u.role in ('admin', 'operador')
  ));

drop policy if exists "Solo Admin elimina calificaciones" on public.tax_qualifications;
create policy "Solo Admin elimina calificaciones"
  on public.tax_qualifications for delete
  to authenticated
  using (exists (
    select 1 from public.nuam_users u where u.auth_uid = auth.uid() and u.role = 'admin'
  ));

drop policy if exists "Usuarios autenticados leen lotes DJ1948" on public.dj1948_batches;
create policy "Usuarios autenticados leen lotes DJ1948"
  on public.dj1948_batches for select
  to authenticated
  using (true);

drop policy if exists "Admin y Operador cargan lotes DJ1948" on public.dj1948_batches;
create policy "Admin y Operador cargan lotes DJ1948"
  on public.dj1948_batches for insert
  to authenticated
  with check (exists (
    select 1 from public.nuam_users u where u.auth_uid = auth.uid() and u.role in ('admin', 'operador')
  ));

drop policy if exists "Solo Admin elimina lotes DJ1948" on public.dj1948_batches;
create policy "Solo Admin elimina lotes DJ1948"
  on public.dj1948_batches for delete
  to authenticated
  using (exists (
    select 1 from public.nuam_users u where u.auth_uid = auth.uid() and u.role = 'admin'
  ));

drop policy if exists "Usuarios autenticados leen auditoria" on public.audit_logs;
create policy "Usuarios autenticados leen auditoria"
  on public.audit_logs for select
  to authenticated
  using (true);

drop policy if exists "Usuarios autenticados registran auditoria" on public.audit_logs;
create policy "Usuarios autenticados registran auditoria"
  on public.audit_logs for insert
  to authenticated
  with check (auth.uid() is not null);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'
      and tablename = 'tax_qualifications'
  ) then
    execute 'alter publication supabase_realtime add table public.tax_qualifications';
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'
      and tablename = 'dj1948_batches'
  ) then
    execute 'alter publication supabase_realtime add table public.dj1948_batches';
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'
      and tablename = 'audit_logs'
  ) then
    execute 'alter publication supabase_realtime add table public.audit_logs';
  end if;
end
$$;

-- Índices B-Tree y compuestos para optimización de consultas frecuentes y políticas RLS
create index if not exists idx_user_role_mkt_act
  on public.nuam_users (role, market, active);

create index if not exists idx_user_auth_uid
  on public.nuam_users (auth_uid) where auth_uid is not null;

create index if not exists idx_qual_mkt_yr_st
  on public.tax_qualifications (mercado, ejercicio, estado);

create index if not exists idx_qual_rut_mkt
  on public.tax_qualifications (rut_emisor, mercado);

create index if not exists idx_qual_updated
  on public.tax_qualifications (updated_at desc);

create index if not exists idx_dj_yr_st
  on public.dj1948_batches (ejercicio, estado);

create index if not exists idx_dj_created
  on public.dj1948_batches (created_at desc);

create index if not exists idx_audit_mod_act
  on public.audit_logs (module, action);

create index if not exists idx_audit_created
  on public.audit_logs (created_at desc);

