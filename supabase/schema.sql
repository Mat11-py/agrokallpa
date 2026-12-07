-- AgroKallpa · esquema MVP
-- RLS: lectura pública de la última corrida ok y sus pronósticos/semáforos.
-- subscriptions y crop_suggestions solo vía service role (rutas de servidor y pipeline).
-- Solo se guarda chat_id de Telegram: ningún teléfono ni nombre.

create extension if not exists pgcrypto;

create table if not exists runs (
  id uuid primary key default gen_random_uuid(),
  gfs_cycle_utc timestamptz,
  created_at timestamptz default now(),
  status text check (status in ('running', 'ok', 'failed')),
  model_version text default 'V8',
  grid_path text,
  error text
);

create table if not exists district_forecast (
  run_id uuid references runs(id) on delete cascade,
  district_id text,
  valid_utc timestamptz,
  t_c real,
  rh real,
  u real,
  v real,
  td_c real,
  t_ref27_c real,
  cloud_cover real,
  precip_prob real,
  precip_mm real,
  primary key (run_id, district_id, valid_utc)
);

create table if not exists semaforos (
  run_id uuid references runs(id) on delete cascade,
  district_id text,
  crop_id text,
  s1_level text,
  s2_level text,
  details jsonb,
  primary key (run_id, district_id, crop_id)
);

create table if not exists subscriptions (
  chat_id bigint,
  district_id text,
  crop_id text,
  active boolean default true,
  created_at timestamptz default now(),
  last_alert_at timestamptz,
  last_levels jsonb,
  primary key (chat_id, district_id, crop_id)
);

create table if not exists crop_suggestions (
  id bigserial primary key,
  crop text,
  district_id text,
  created_at timestamptz default now()
);

create index if not exists runs_status_created_idx
  on runs (status, created_at desc);

create index if not exists district_forecast_district_valid_idx
  on district_forecast (district_id, valid_utc);

create index if not exists subscriptions_active_idx
  on subscriptions (active)
  where active = true;

alter table runs enable row level security;
alter table district_forecast enable row level security;
alter table semaforos enable row level security;
alter table subscriptions enable row level security;
alter table crop_suggestions enable row level security;

drop policy if exists "public read ok runs" on runs;
create policy "public read ok runs"
  on runs
  for select
  to anon, authenticated
  using (status = 'ok');

drop policy if exists "public read forecasts of ok runs" on district_forecast;
create policy "public read forecasts of ok runs"
  on district_forecast
  for select
  to anon, authenticated
  using (
    exists (
      select 1 from runs
      where runs.id = district_forecast.run_id
        and runs.status = 'ok'
    )
  );

drop policy if exists "public read semaforos of ok runs" on semaforos;
create policy "public read semaforos of ok runs"
  on semaforos
  for select
  to anon, authenticated
  using (
    exists (
      select 1 from runs
      where runs.id = semaforos.run_id
        and runs.status = 'ok'
    )
  );

-- Grants explícitos: las tablas nuevas ya no se exponen solas a la Data API.
grant usage on schema public to anon, authenticated, service_role;

grant select on public.runs to anon, authenticated;
grant select on public.district_forecast to anon, authenticated;
grant select on public.semaforos to anon, authenticated;

grant select, insert, update, delete on public.runs to service_role;
grant select, insert, update, delete on public.district_forecast to service_role;
grant select, insert, update, delete on public.semaforos to service_role;
grant select, insert, update, delete on public.subscriptions to service_role;
grant select, insert, update, delete on public.crop_suggestions to service_role;
grant usage, select on sequence public.crop_suggestions_id_seq to service_role;

revoke all on public.subscriptions from anon, authenticated;
revoke all on public.crop_suggestions from anon, authenticated;

-- Sin políticas públicas de insert/update/delete.
-- El pipeline y las rutas de servidor usan la service role, que omite RLS.

comment on table subscriptions is
  'Suscripciones de Telegram. Solo chat_id; sin teléfono ni nombre. Acceso exclusivo por service role.';
comment on table crop_suggestions is
  'Sugerencias de otros cultivos. Acceso exclusivo por service role.';

insert into storage.buckets (id, name, public)
values ('forecasts', 'forecasts', true)
on conflict (id) do update set public = excluded.public;
