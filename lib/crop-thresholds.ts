import type { CropId } from "@/lib/crops";
import cropsJson from "@/pipeline/config/crops.json";

type CropConfig = {
  id: string;
  name: string;
  uses_canopy: boolean;
  s1: { verde_gt: number; rojo_lte: number; note: string };
  s2: {
    pathogen: string;
    verde_lt: number;
    rojo_gte: number;
  };
};

const CROPS_CFG = cropsJson as Record<CropId, CropConfig>;

const SHORT: Record<CropId, string> = {
  papa: "papas",
  flores: "flores",
  palta: "paltas",
};

/**
 * Umbrales únicos: mismos números que pipeline/rules.py vía pipeline/config/crops.json.
 * Helada: verde si T > verde_gt; rojo si T ≤ rojo_lte; ámbar entre ambos.
 * Hongo: verde si racha < verde_lt; rojo si racha ≥ rojo_gte.
 */
export type CropThresholds = {
  frostDamageC: number;
  frostWatchC: number;
  fungusHoursWatch: number;
  fungusHoursDanger: number;
  shortName: string;
  usesCanopy: boolean;
  pathogen: string;
};

export const CROP_THRESHOLDS: Record<CropId, CropThresholds> = {
  papa: fromCfg("papa"),
  flores: fromCfg("flores"),
  palta: fromCfg("palta"),
};

function fromCfg(id: CropId): CropThresholds {
  const c = CROPS_CFG[id];
  return {
    // Daño = umbral rojo de rules.py; atención = umbral verde.
    frostDamageC: c.s1.rojo_lte,
    frostWatchC: c.s1.verde_gt,
    fungusHoursWatch: c.s2.verde_lt,
    fungusHoursDanger: c.s2.rojo_gte,
    shortName: SHORT[id],
    usesCanopy: c.uses_canopy,
    pathogen: c.s2.pathogen,
  };
}

export function recommendedUmbral(tipo: "helada" | "hongo" | "lluvia" | "viento", cropId: CropId): number {
  const th = CROP_THRESHOLDS[cropId];
  if (tipo === "helada") return th.frostDamageC;
  if (tipo === "hongo") return th.fungusHoursWatch;
  if (tipo === "lluvia") return 50;
  return 7;
}
