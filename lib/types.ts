import type { CropId } from "@/lib/crops";

export type Level = "verde" | "amarillo" | "rojo";

export type SemaforoDetails = {
  crop_id: CropId;
  crop_name: string;
  s1: {
    level: Level;
    t_min_2m: number;
    t_canopy: number | null;
    t_min_hour_pe: string;
    wind_ms: number;
    wind_label: "Calma" | "Moderado" | "Ventilado";
    t_ref27_c: number | null;
    correction_c: number | null;
    cloud_cover_night: number | null;
    clear_sky: boolean;
    clear_sky_note: string | null;
    note: string;
  };
  s2: {
    level: Level;
    pathogen: string;
    streak_hours: number;
    rain_flag: boolean;
    rain_note: string | null;
  };
};

export type SemaforoRow = {
  district_id: string;
  crop_id: CropId;
  s1_level: Level;
  s2_level: Level;
  details: SemaforoDetails;
};

export type ForecastHour = {
  district_id: string;
  valid_utc: string;
  t_c: number;
  rh: number;
  u: number;
  v: number;
  td_c: number | null;
  t_ref27_c: number | null;
  cloud_cover: number | null;
  precip_prob: number | null;
  precip_mm: number | null;
};

export type OkRun = {
  id: string;
  created_at: string;
  gfs_cycle_utc: string | null;
  grid_path: string | null;
};

export type ConsultBundle = {
  run: OkRun;
  semaforos: SemaforoRow[];
  forecasts: ForecastHour[];
};

export type HourPoint = {
  hour: string;
  stamp: string;
  t: number;
  rh: number;
  tRef: number | null;
  frost: boolean;
  pathogen: boolean;
};

/** @deprecated usa SEMAFORO_LABEL de lib/glossary — escala única Sin riesgo / Atento / Peligro */
export const LEVEL_LABEL: Record<Level, string> = {
  verde: "Sin riesgo",
  amarillo: "Atento",
  rojo: "Peligro",
};

/** @deprecated usa SEMAFORO_LABEL — misma escala para helada y hongo */
export const LEVEL_LABEL_S2: Record<Level, string> = {
  verde: "Sin riesgo",
  amarillo: "Atento",
  rojo: "Peligro",
};
