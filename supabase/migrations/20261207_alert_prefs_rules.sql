-- BORRADOR Fase 3 — NO aplicar hasta confirmación de Mateo.
-- Extiende alert_prefs para modo personalizado + rules_json.

alter table public.alert_prefs
  add column if not exists prompt_text text,
  add column if not exists rules_json jsonb;

-- mode ya existe como text check (recomendado|personalizado).
-- hora_resumen: ampliar a 05/06 si hace falta (ya incluye 05:00).
alter table public.alert_prefs drop constraint if exists alert_prefs_hora_resumen_check;
alter table public.alert_prefs
  add constraint alert_prefs_hora_resumen_check
  check (hora_resumen in ('05:00', '06:00', '17:00', '18:00', '19:00', '20:00'));

comment on column public.alert_prefs.prompt_text is 'Texto original del agricultor en modo personalizado.';
comment on column public.alert_prefs.rules_json is 'Plantilla aceptada de reglas (helada/hongo/lluvia/viento).';
