import type { ConsultBundle, ForecastHour, OkRun, SemaforoRow } from "@/lib/types";
import { publicSupabase } from "@/lib/supabase/public";

export async function loadLatestConsult(): Promise<
  { ok: true; bundle: ConsultBundle } | { ok: false; reason: string }
> {
  const sb = publicSupabase();
  if (!sb) {
    return { ok: false, reason: "Falta la configuración pública de Supabase." };
  }

  const runRes = await sb
    .from("runs")
    .select("id, created_at, gfs_cycle_utc, grid_path")
    .eq("status", "ok")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (runRes.error) {
    return { ok: false, reason: "No se pudo leer la última corrida." };
  }
  const run = runRes.data as OkRun | null;
  if (!run) {
    return { ok: false, reason: "Todavía no hay una corrida lista." };
  }

  const [semaRes, forecastRes] = await Promise.all([
    sb
      .from("semaforos")
      .select("district_id, crop_id, s1_level, s2_level, details")
      .eq("run_id", run.id),
    sb
      .from("district_forecast")
      .select("district_id, valid_utc, t_c, rh, u, v, td_c, t_ref27_c, cloud_cover, precip_prob, precip_mm")
      .eq("run_id", run.id)
      .order("valid_utc", { ascending: true }),
  ]);

  if (semaRes.error || forecastRes.error) {
    return { ok: false, reason: "La corrida está lista, pero faltan datos de consulta." };
  }

  return {
    ok: true,
    bundle: {
      run,
      semaforos: (semaRes.data ?? []) as SemaforoRow[],
      forecasts: (forecastRes.data ?? []) as ForecastHour[],
    },
  };
}
