import type { CropId } from "@/lib/crops";

export type Level = "verde" | "amarillo" | "rojo";

export type HourPoint = {
  hour: string;
  t: number;
  rh: number;
  tRef: number;
  frost: boolean;
  pathogen: boolean;
};

export type DemoConsult = {
  s1: Level;
  s2: Level;
  tMin2m: number;
  tCanopy: number | null;
  tMinHour: string;
  windLabel: "Calma" | "Moderado" | "Ventilado";
  clearSky: boolean;
  tRef27: number;
  correction: number;
  streakHours: number;
  rainFlag: boolean;
  s1Note: string;
  hours: HourPoint[];
};

const NOTES: Record<CropId, string> = {
  papa: "A T 2 m = 1,0 °C, el dosel bordea −0,8 °C (umbral de daño severo: −1 °C a −2 °C).",
  flores: "Pétalos y botones sufren daño comercial desde 0 °C en tejido (T dosel).",
  palta: "Evaluado en T 2 m directo: menos de 7,0 °C afecta floración y cuajado; 0 °C o menos daña brotes y follaje.",
};

function hoursFor(crop: CropId, tMin: number): HourPoint[] {
  const frostFloor = crop === "papa" ? 3.5 : crop === "flores" ? 4 : 7;
  const rhNeed = crop === "palta" ? 85 : 90;
  const tLo = crop === "palta" ? 15 : 10;
  const tHi = crop === "papa" ? 20 : crop === "flores" ? 22 : 30;
  const start = crop === "palta" ? 8 : 2;
  return Array.from({ length: 24 }, (_, i) => {
    const h = (start + i) % 24;
    const night = h <= 7;
    const t = night ? tMin + (h === 5 ? 0 : 1.4 + (h % 3) * 0.4) : 11 + ((h - 8) % 8);
    const rh = night ? 92 - (h % 3) : 68 + (h % 5);
    const hour = `${String(h).padStart(2, "0")}:00`;
    return {
      hour,
      t: Number(t.toFixed(1)),
      rh,
      tRef: Number((t + 6.1).toFixed(1)),
      frost: night && t <= frostFloor,
      pathogen: t >= tLo && t <= tHi && rh >= rhNeed,
    };
  });
}

const BY_CROP: Record<CropId, Omit<DemoConsult, "hours" | "s1Note">> = {
  papa: {
    s1: "amarillo",
    s2: "amarillo",
    tMin2m: 1.2,
    tCanopy: -0.6,
    tMinHour: "05:00",
    windLabel: "Calma",
    clearSky: true,
    tRef27: 7.5,
    correction: -6.3,
    streakHours: 6,
    rainFlag: true,
  },
  flores: {
    s1: "rojo",
    s2: "verde",
    tMin2m: 1.6,
    tCanopy: -0.2,
    tMinHour: "04:00",
    windLabel: "Calma",
    clearSky: true,
    tRef27: 6.8,
    correction: -5.2,
    streakHours: 4,
    rainFlag: false,
  },
  palta: {
    s1: "amarillo",
    s2: "rojo",
    tMin2m: 4.4,
    tCanopy: null,
    tMinHour: "05:00",
    windLabel: "Moderado",
    clearSky: false,
    tRef27: 9.1,
    correction: -4.7,
    streakHours: 11,
    rainFlag: true,
  },
};

export function getDemoConsult(cropId: CropId): DemoConsult {
  const base = BY_CROP[cropId];
  return {
    ...base,
    s1Note: NOTES[cropId],
    hours: hoursFor(cropId, base.tMin2m),
  };
}

/** Escala única: Sin riesgo / Atento / Peligro (misma que lib/glossary). */
export const LEVEL_LABEL: Record<Level, string> = {
  verde: "Sin riesgo",
  amarillo: "Atento",
  rojo: "Peligro",
};

export const LEVEL_LABEL_S2: Record<Level, string> = {
  verde: "Sin riesgo",
  amarillo: "Atento",
  rojo: "Peligro",
};
