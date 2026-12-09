import { CROP_THRESHOLDS } from "@/lib/crop-thresholds";
import { SEMAFORO_LABEL } from "@/lib/glossary";
import {
  firstDayLabel,
  formatHourAmPm,
  formatHoursSeguidas,
  formatInt,
  formatMm,
  formatTempC,
  rainPercent,
  rainPercentOrNull,
  withUnit,
} from "@/lib/format";
import { highestLevel } from "@/lib/message";
import type { CropId } from "@/lib/crops";
import type { ForecastHour, Level, SemaforoDetails } from "@/lib/types";

export function frostHeadline(districtName: string, details: SemaforoDetails) {
  const hour = formatHourAmPm(details.s1.t_min_hour_pe);
  const temp = formatTempC(details.s1.t_min_2m);
  if (details.s1.level === "verde") {
    return `Esta noche no hay riesgo de helada en ${districtName}. Lo más frío: ${temp} a las ${hour}`;
  }
  if (details.s1.level === "amarillo") {
    return `Esta noche hay que vigilar la helada en ${districtName}. Lo más frío: ${temp} a las ${hour}`;
  }
  return `Alerta de helada en ${districtName}. Lo más frío: ${temp} a las ${hour}`;
}

/** Nivel semáforo solo helada / hongo (rules.py). */
export function rainLevelToday(hours: ForecastHour[]): Level {
  if (!hours.length) return "verde";
  const peak = Math.max(0, ...hours.map((h) => rainPercent(h.precip_prob)));
  if (peak >= 70) return "rojo";
  if (peak >= 40) return "amarillo";
  return "verde";
}

export type MainRiskKind = "helada" | "hongo" | "tranquilo";

export type MainRiskCard = {
  kind: MainRiskKind;
  level: Level;
  phrase: string;
};

export type RainInfo = {
  show: boolean;
  text: string;
};

function sumPrecipMm(hours: ForecastHour[]) {
  return hours.reduce((s, h) => s + (h.precip_mm != null && Number.isFinite(h.precip_mm) ? h.precip_mm : 0), 0);
}

function peakProb(hours: ForecastHour[]) {
  let peak: number | null = null;
  for (const h of hours) {
    const p = rainPercentOrNull(h.precip_prob);
    if (p == null) continue;
    peak = peak == null ? p : Math.max(peak, p);
  }
  return peak;
}

/** Dato informativo de lluvia (no afecta el semáforo). */
export function rainInfoToday(hours: ForecastHour[]): RainInfo {
  if (!hours.length) return { show: false, text: "" };
  const peak = peakProb(hours);
  const mm = sumPrecipMm(hours);
  const mmRounded = Math.round(mm * 10) / 10;

  if (peak == null) {
    if (mmRounded > 0.05) {
      return { show: true, text: `Lluvia prevista: ${formatMm(mmRounded, mmRounded < 10 ? 1 : 0)}` };
    }
    return { show: false, text: "" };
  }
  if (peak >= 70) {
    const mmPart = mmRounded > 0.05 ? ` · unos ${formatMm(mmRounded, mmRounded < 10 ? 1 : 0)}` : "";
    return { show: true, text: `Lluvia muy probable hoy${mmPart}` };
  }
  if (peak >= 40) {
    return { show: true, text: "Puede llover hoy" };
  }
  if (mmRounded > 0.05) {
    return { show: true, text: `Lluvia prevista: ${formatMm(mmRounded, mmRounded < 10 ? 1 : 0)}` };
  }
  return { show: false, text: "" };
}

/** Riesgo más grave solo entre helada (noche) y hongo (días). */
export function mainRiskCard(
  districtName: string,
  details: SemaforoDetails,
  _todayHours: ForecastHour[],
  cropShortName: string,
  nowMs = Date.now(),
): MainRiskCard {
  const top = highestLevel(details.s1.level, details.s2.level);
  const when = firstDayLabel(nowMs);
  if (top === "verde") {
    return {
      kind: "tranquilo",
      level: "verde",
      phrase: `${when}: sin riesgos para tus ${cropShortName}. Lo más frío: ${formatTempC(details.s1.t_min_2m)} a las ${formatHourAmPm(details.s1.t_min_hour_pe)}`,
    };
  }
  if (RANK(details.s1.level) >= RANK(details.s2.level)) {
    return { kind: "helada", level: details.s1.level, phrase: frostHeadline(districtName, details) };
  }
  return {
    kind: "hongo",
    level: details.s2.level,
    phrase: `${details.s2.pathogen} en ${districtName}: ${SEMAFORO_LABEL[details.s2.level].toLowerCase()}. ${formatHoursSeguidas(details.s2.streak_hours)} de humedad alta en los próximos 3 días.`,
  };
}

export function heroPhrase(
  districtName: string,
  details: SemaforoDetails,
  todayHours: ForecastHour[] = [],
  cropShortName = "cultivos",
  nowMs = Date.now(),
) {
  return mainRiskCard(districtName, details, todayHours, cropShortName, nowMs).phrase;
}

function RANK(level: Level) {
  return level === "rojo" ? 2 : level === "amarillo" ? 1 : 0;
}

export function frostAdvice(details: SemaforoDetails) {
  const th = CROP_THRESHOLDS[details.crop_id as CropId];
  const x = th.frostDamageC;
  const t = details.s1.t_min_2m;
  if (t > x) {
    return `Se daña bajo ${formatTempC(x)}. Esta noche llega a ${formatTempC(t)}: aún faltan ${withUnit(formatInt(t - x), "°C")}.`;
  }
  return `Se daña bajo ${formatTempC(x)}. Esta noche llega a ${formatTempC(t)}: está en zona de daño.`;
}

export function pathogenAdvice(details: SemaforoDetails) {
  const base = `${details.s2.pathogen}: ${formatHoursSeguidas(details.s2.streak_hours)} de humedad alta en los próximos 3 días. ${SEMAFORO_LABEL[details.s2.level]}.`;
  if (details.s2.rain_flag) {
    return `${base} Posible lluvia en 24${"\u00a0"}h: el producto de contacto se puede lavar.`;
  }
  return base;
}

export function levelChipLabel(_kind: "s1" | "s2", level: Level) {
  return SEMAFORO_LABEL[level];
}

export function topLevel(details: SemaforoDetails): Level {
  return highestLevel(details.s1.level, details.s2.level);
}
