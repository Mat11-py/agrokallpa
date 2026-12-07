-- Extiende link_codes para asociar chat tras /start link_<code>
alter table public.link_codes add column if not exists consumed_by bigint;
alter table public.link_codes add column if not exists draft jsonb;
