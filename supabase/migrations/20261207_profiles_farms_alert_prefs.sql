-- BORRADOR para confirmación (fase 4). NO aplicar hasta que Mateo lo apruebe.
-- Alcance mínimo: profiles + farms (1 chacra) + alert_prefs (helada + hora + inmediato).

create table if not exists public.profiles (
  telegram_id bigint primary key,
  nickname text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.farms (
  id uuid primary key default gen_random_uuid(),
  telegram_id bigint not null references public.profiles (telegram_id) on delete cascade,
  district_id text not null,
  crop_id text not null,
  name text not null default 'Mi chacra',
  is_primary boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index if not exists farms_one_primary_per_profile
  on public.farms (telegram_id)
  where is_primary;

create table if not exists public.alert_prefs (
  farm_id uuid primary key references public.farms (id) on delete cascade,
  mode text not null default 'recomendado' check (mode in ('recomendado', 'personalizado')),
  helada_umbral_c numeric(4,1),
  horas_humedad int,
  prob_lluvia int,
  hora_resumen text not null default '18:00' check (hora_resumen in ('05:00', '17:00', '18:00', '19:00', '20:00')),
  inmediato boolean not null default true,
  silencio_desde text,
  silencio_hasta text,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.farms enable row level security;
alter table public.alert_prefs enable row level security;

-- RLS real dependerá de la sesión firmada (JWT/cookie). Placeholder:
-- create policy profiles_own on public.profiles for all using (telegram_id = current_setting('request.jwt.claim.telegram_id')::bigint);
