import { CROP_THRESHOLDS } from "@/lib/crop-thresholds";
import { getCrop, type CropId } from "@/lib/crops";
import { dayKeyPe, firstDayLabel, formatHourAmPm, formatPercent, hastaHour, rainPercent } from "@/lib/format";
import { hourFlags } from "@/lib/shading";
import { peruHour } from "@/lib/time";
import type { ForecastHour, Level } from "@/lib/types";

/** Offset de dosel (igual que pipeline/rules.py CANOPY_OFFSET). */
const CANOPY_OFFSET_C = 1.8;

/**
 * Ayudas de la pantalla Pronóstico: ventanas por día (hora de Perú), riesgo por hora
 * y frases en palabras. Todo es puro (sin React) para que sea fácil de probar.
 */

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const PERU_OFFSET_MS = 5 * HOUR_MS; // UTC-5 todo el año, sin horario de verano
const WINDOW_START_HOUR = 7; // cada ventana de día arranca/termina a las 7 a. m.

const RANK: Record<Level, number> = { verde: 0, amarillo: 1, rojo: 2 };

export function maxLevel(a: Level, b: Level): Level {
  return RANK[a] >= RANK[b] ? a : b;
}

export function isAtento(level: Level) {
  return level !== "verde";
}

// ---------------------------------------------------------------------------
// Ventanas de día
// ---------------------------------------------------------------------------

export type DayWindow = {
  id: "hoy" | "manana" | "dia3";
  /** "Hoy y esta noche" / "Esta noche", "Mañana" o el día de la semana ("Viernes"). */
  name: string;
  /** "hasta la 1 a. m." / "hasta las 3 p. m." cuando el pronóstico no cubre toda la ventana. */
  untilLabel: string | null;
  startMs: number;
  endMs: number;
  hours: ForecastHour[];
};

function peruMidnightMs(ms: number) {
  return Math.floor((ms - PERU_OFFSET_MS) / DAY_MS) * DAY_MS + PERU_OFFSET_MS;
}

const WEEKDAY_LONG = new Intl.DateTimeFormat("es-PE", { weekday: "long", timeZone: "America/Lima" });

export function capitalize(text: string) {
  return text.length ? text[0].toLocaleUpperCase("es-PE") + text.slice(1) : text;
}

/** "Viernes", "Sábado"… para el día calendario (Perú) que contiene `ms`. */
export function weekdayNamePe(ms: number) {
  return capitalize(WEEKDAY_LONG.format(new Date(ms)));
}

/**
 * Tres ventanas seguidas que cortan a las 7 a. m. (la madrugada queda con la noche que la precede):
 *  1. Hoy y esta noche / Esta noche (según hora Perú): desde ahora hasta las 7 a. m. del día siguiente.
 *  2. Mañana: de 7 a. m. a 7 a. m.
 *  3. El día que sigue a Mañana, con su nombre ("Viernes").
 */
export function buildDayWindows(rows: ForecastHour[], nowMs: number): DayWindow[] {
  const sorted = [...rows].sort((a, b) => Date.parse(a.valid_utc) - Date.parse(b.valid_utc));
  const day0 = peruMidnightMs(nowMs);
  const seven = WINDOW_START_HOUR * HOUR_MS;
  const edges = [
    Math.floor(nowMs / HOUR_MS) * HOUR_MS,
    day0 + DAY_MS + seven,
    day0 + 2 * DAY_MS + seven,
    day0 + 3 * DAY_MS + seven,
  ];
  const meta: { id: DayWindow["id"]; name: string }[] = [
    { id: "hoy", name: firstDayLabel(nowMs) },
    { id: "manana", name: "Mañana" },
    { id: "dia3", name: weekdayNamePe(day0 + 2 * DAY_MS + 12 * HOUR_MS) },
  ];

  const out: DayWindow[] = [];
  meta.forEach((m, i) => {
    const startMs = edges[i];
    const endMs = edges[i + 1];
    const hours = sorted.filter((h) => {
      const t = Date.parse(h.valid_utc);
      return t >= startMs && t < endMs;
    });
    if (!hours.length) return;
    const lastMs = Date.parse(hours[hours.length - 1].valid_utc);
    const incomplete = lastMs + HOUR_MS < endMs;
    out.push({
      ...m,
      untilLabel: incomplete ? hastaHour(hours[hours.length - 1].valid_utc) : null,
      startMs,
      endMs,
      hours,
    });
  });
  return out;
}

/**
 * Ancla “ahora” a la hora actual (America/Lima vía epoch), redondeada a la hora.
 * No vuelve al inicio de la corrida: si el pronóstico ya pasó, usa la última hora disponible.
 */
export function pickNowMs(rows: ForecastHour[], _runIso: string, realNowMs: number) {
  const floored = Math.floor(realNowMs / HOUR_MS) * HOUR_MS;
  if (!rows.length) return floored;
  let last = -Infinity;
  for (const h of rows) last = Math.max(last, Date.parse(h.valid_utc));
  if (floored <= last) return floored;
  return Math.floor(last / HOUR_MS) * HOUR_MS;
}

// ---------------------------------------------------------------------------
// Riesgo por hora
// ---------------------------------------------------------------------------

export type HourRisk = {
  /** T 2 m: misma base que rules.py / s1_level para comparar con umbrales. */
  frostCompareC: number;
  /** Temperatura “en las hojas” para mostrar (null en palta). */
  canopyC: number | null;
  frost: Level;
  fungus: Level;
  level: Level;
  /** Horas húmedas seguidas a las que pertenece esta hora (0 si no aplica). */
  streak: number;
};

/** Temperatura de comparación con rules.py: T 2 m (misma base que s1_level). */
export function frostCompareTempC(h: ForecastHour, _cropId?: CropId) {
  void _cropId;
  return h.t_c;
}

/** Para mostrar “en las hojas”: t_c − 1,8 °C en papa/flores; null en palta. */
export function canopyDisplayTempC(h: ForecastHour, cropId: CropId) {
  if (!getCrop(cropId).usesCanopy) return null;
  return h.t_c - CANOPY_OFFSET_C;
}

/**
 * Nivel por hora con `hourFlags`: helada (Atento/Peligro según el umbral de daño del cultivo)
 * y hongo (según cuántas horas húmedas seguidas haya, como `FungusBar`).
 */
export function computeHourRisks(rows: ForecastHour[], cropId: CropId, runIso: string) {
  const th = CROP_THRESHOLDS[cropId];
  const sorted = [...rows].sort((a, b) => Date.parse(a.valid_utc) - Date.parse(b.valid_utc));
  const map = new Map<string, HourRisk>();

  // Una racha = horas seguidas con `hourFlags.pathogen`.
  let run: { key: string }[] = [];
  let prevMs = -Infinity;
  const closeRun = () => {
    const len = run.length;
    const fungus: Level = len >= th.fungusHoursDanger ? "rojo" : len >= th.fungusHoursWatch ? "amarillo" : "verde";
    for (const r of run) {
      const cur = map.get(r.key);
      if (cur) {
        cur.fungus = fungus;
        cur.streak = len;
        cur.level = maxLevel(cur.frost, fungus);
      }
    }
    run = [];
  };

  for (const h of sorted) {
    const t = Date.parse(h.valid_utc);
    const flags = hourFlags(h, cropId, runIso);
    const frostCompareC = frostCompareTempC(h, cropId);
    const canopyC = canopyDisplayTempC(h, cropId);
    const frost: Level = flags.frost ? (frostCompareC <= th.frostDamageC ? "rojo" : "amarillo") : "verde";
    map.set(h.valid_utc, { frostCompareC, canopyC, frost, fungus: "verde", level: frost, streak: 0 });

    const contiguous = t - prevMs <= 1.5 * HOUR_MS;
    if (flags.pathogen) {
      if (!contiguous) closeRun();
      run.push({ key: h.valid_utc });
    } else {
      closeRun();
    }
    prevMs = t;
  }
  closeRun();
  return map;
}

export function riskOf(map: Map<string, HourRisk>, h: ForecastHour): HourRisk {
  return (
    map.get(h.valid_utc) ?? {
      frostCompareC: h.t_c,
      canopyC: null,
      frost: "verde",
      fungus: "verde",
      level: "verde",
      streak: 0,
    }
  );
}

// ---------------------------------------------------------------------------
// Resumen de una ventana
// ---------------------------------------------------------------------------

export function windSpeed(h: ForecastHour) {
  return Math.hypot(h.u, h.v);
}

export function windWord(ms: number) {
  if (ms < 1.5) return "calma";
  if (ms < 4) return "suave";
  if (ms < 7) return "moderado";
  return "fuerte";
}

/** Frase de viento ("viento suave", "casi sin viento"). */
export function windPhrase(ms: number) {
  const w = windWord(ms);
  return w === "calma" ? "casi sin viento" : `viento ${w}`;
}

export function rainWord(percent: number) {
  if (percent >= 80) return "lluvia casi segura";
  if (percent >= 50) return "lluvia probable";
  if (percent >= 20) return "poca chance de lluvia";
  return "sin lluvia";
}

export function skyPhrase(h: ForecastHour) {
  const rain = rainPercent(h.precip_prob);
  const cloud = h.cloud_cover ?? 0;
  if (rain >= 80) return "Lluvia casi segura";
  if (rain >= 50) return "Nublado con lluvia probable";
  if (rain >= 20) return "Nublado, poca chance de lluvia";
  if (cloud >= 70) return "Nublado";
  if (cloud >= 35) return "Algo nublado";
  return "Despejado";
}

export type SkyKind = "sun" | "partly" | "cloud" | "rain" | "moon" | "moon-cloud";

export function skyKind(h: { precip_prob: number | null; cloud_cover: number | null }, night = false): SkyKind {
  const rain = rainPercent(h.precip_prob);
  const cloud = h.cloud_cover ?? 0;
  if (rain >= 50) return "rain";
  if (rain >= 20 || cloud >= 70) return "cloud";
  if (cloud >= 35) return night ? "moon-cloud" : "partly";
  return night ? "moon" : "sun";
}

/** Noche entera = 0 … día entero = 1 de noche (para cielo, estrellas y bandas). Hora entera de Perú. */
export function nightWeight(hour: number) {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 20 || h < 5) return 1;
  if (h >= 7 && h < 18) return 0;
  if (h < 7) return (7 - h) / 2;
  return (h - 18) / 2;
}

/** Brillo de amanecer/atardecer: pico a las 6 a. m. y a las 6:30 p. m. */
export function twilightWeight(hour: number) {
  const h = ((hour % 24) + 24) % 24;
  const dawn = Math.max(0, 1 - Math.abs(h - 6) / 1.5);
  const dusk = Math.max(0, 1 - Math.abs(h - 18.5) / 1.6);
  return Math.max(dawn, dusk);
}

export function isDarkHour(hour: number) {
  return nightWeight(hour) >= 0.5;
}

export type WindowSummary = {
  tMin: number;
  tMax: number;
  rainMax: number;
  risk: Level;
  coldestIdx: number;
  warmestIdx: number;
  rainiestIdx: number;
  /** Madrugada más fría (0–7 h); si no hay madrugada en la ventana, la hora más fría. */
  dawnIdx: number;
  dawnIsNight: boolean;
  streakHours: number;
  windAvg: number;
  windPeakIdx: number;
};

export function summarizeWindow(hours: ForecastHour[], risks: Map<string, HourRisk>): WindowSummary {
  let coldestIdx = 0;
  let warmestIdx = 0;
  let rainiestIdx = 0;
  let dawnIdx = -1;
  let windPeakIdx = 0;
  let risk: Level = "verde";
  let streakHours = 0;
  let windSum = 0;

  hours.forEach((h, i) => {
    if (h.t_c < hours[coldestIdx].t_c) coldestIdx = i;
    if (h.t_c > hours[warmestIdx].t_c) warmestIdx = i;
    if (rainPercent(h.precip_prob) > rainPercent(hours[rainiestIdx].precip_prob)) rainiestIdx = i;
    if (peruHour(h.valid_utc) < 8 && (dawnIdx < 0 || h.t_c < hours[dawnIdx].t_c)) dawnIdx = i;
    if (windSpeed(h) > windSpeed(hours[windPeakIdx])) windPeakIdx = i;
    windSum += windSpeed(h);
    const r = riskOf(risks, h);
    risk = maxLevel(risk, r.level);
    streakHours = Math.max(streakHours, r.streak);
  });

  return {
    tMin: hours.length ? hours[coldestIdx].t_c : 0,
    tMax: hours.length ? hours[warmestIdx].t_c : 0,
    rainMax: hours.length ? rainPercent(hours[rainiestIdx].precip_prob) : 0,
    risk,
    coldestIdx,
    warmestIdx,
    rainiestIdx,
    dawnIdx: dawnIdx >= 0 ? dawnIdx : coldestIdx,
    dawnIsNight: dawnIdx >= 0,
    streakHours,
    windAvg: hours.length ? windSum / hours.length : 0,
    windPeakIdx,
  };
}

/** Racha más larga de horas con ≥ 50 % de lluvia (o la hora con más chance si ninguna llega a 50). */
export function rainWindow(hours: ForecastHour[]) {
  let best: { start: number; end: number } | null = null;
  let start = -1;
  for (let i = 0; i <= hours.length; i += 1) {
    const on = i < hours.length && rainPercent(hours[i].precip_prob) >= 50;
    if (on && start < 0) start = i;
    if (!on && start >= 0) {
      if (!best || i - start > best.end - best.start + 1) best = { start, end: i - 1 };
      start = -1;
    }
  }
  if (!best) return null;
  let peak = best.start;
  for (let i = best.start; i <= best.end; i += 1) {
    if (rainPercent(hours[i].precip_prob) > rainPercent(hours[peak].precip_prob)) peak = i;
  }
  return { ...best, peak };
}

/** Horas 06:00–17:59 de un día calendario (America/Lima), ordenadas. */
export function filterDaylightHours(hours: ForecastHour[], dayKey: string) {
  return hours
    .filter((h) => dayKeyPe(h.valid_utc) === dayKey)
    .filter((h) => {
      const hr = peruHour(h.valid_utc);
      return hr >= 6 && hr < 18;
    })
    .sort((a, b) => Date.parse(a.valid_utc) - Date.parse(b.valid_utc));
}

/**
 * Franja de horas consecutivas con la probabilidad máxima (para "Hoy/Mañana de día").
 * Una sola hora → start === end.
 */
export function peakProbBand(hours: ForecastHour[]) {
  if (!hours.length) return null;
  let maxP = 0;
  for (const h of hours) maxP = Math.max(maxP, rainPercent(h.precip_prob));
  if (maxP <= 0) return null;
  let best: { start: number; end: number; pct: number } | null = null;
  let start = -1;
  for (let i = 0; i <= hours.length; i += 1) {
    const on = i < hours.length && rainPercent(hours[i].precip_prob) === maxP;
    if (on && start < 0) start = i;
    if (!on && start >= 0) {
      const end = i - 1;
      if (!best || end - start > best.end - best.start) best = { start, end, pct: maxP };
      start = -1;
    }
  }
  return best;
}

/** Texto de lluvia para la tarjeta "Hoy/Mañana de día" (solo 06–18 del día). */
export function daylightRainPhrase(hours: ForecastHour[], dayKey: string) {
  const daylight = filterDaylightHours(hours, dayKey);
  if (!daylight.length) return "Sin lluvia probable en este tramo.";
  const band = peakProbBand(daylight);
  if (!band || band.pct < 20) return "Sin lluvia probable en este tramo.";
  const startH = formatHourAmPm(daylight[band.start]!.valid_utc);
  const endH = formatHourAmPm(daylight[band.end]!.valid_utc);
  const pct = formatPercent(band.pct);
  if (band.start === band.end) {
    return `Lluvia más probable a las ${startH} (${pct}).`;
  }
  return `Lluvia más probable entre ${startH} y ${endH} (${pct}).`;
}

/** Hora (ISO) en que termina la hora `iso`, para decir "entre las 2 y las 5 p. m.". */
export function endOfHourIso(iso: string) {
  return new Date(Date.parse(iso) + HOUR_MS).toISOString();
}

/** Inclinación del viento en grados (positivo = hacia la derecha). */
export function windLeanDeg(h: ForecastHour) {
  const speed = windSpeed(h);
  const dir = Math.abs(h.u) < 0.3 ? (h.v >= 0 ? 1 : -1) : Math.sign(h.u);
  return dir * Math.min(speed * 2.5, 16);
}
