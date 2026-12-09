import { CROP_THRESHOLDS } from "@/lib/crop-thresholds";
import { SEMAFORO_LABEL } from "@/lib/glossary";
import { formatHourAmPm, formatInt, formatTempC, rainPercent } from "@/lib/format";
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

export function rainLevelToday(hours: ForecastHour[]): Level {
  if (!hours.length) return "verde";
  const peak = Math.max(0, ...hours.map((h) => rainPercent(h.precip_prob)));
  if (peak >= 70) return "rojo";
  if (peak >= 40) return "amarillo";
  return "verde";
}

export type MainRiskKind = "helada" | "hongo" | "lluvia" | "tranquilo";

export type MainRiskCard = {
  kind: MainRiskKind;
  level: Level;
  phrase: string;
};

/** Riesgo más grave entre helada (noche), hongo (días) y lluvia fuerte (hoy). */
export function mainRiskCard(
  districtName: string,
  details: SemaforoDetails,
  todayHours: ForecastHour[],
  cropShortName: string,
): MainRiskCard {
  const rainLvl = rainLevelToday(todayHours);
  const rainPeak = todayHours.length ? Math.max(0, ...todayHours.map((h) => rainPercent(h.precip_prob))) : 0;
  const candidates: { kind: MainRiskKind; level: Level; rank: number }[] = [
    { kind: "helada", level: details.s1.level, rank: RANK(details.s1.level) },
    { kind: "hongo", level: details.s2.level, rank: RANK(details.s2.level) },
    { kind: "lluvia", level: rainLvl, rank: RANK(rainLvl) },
  ];
  candidates.sort((a, b) => b.rank - a.rank);
  const top = candidates[0]!;
  if (top.rank === 0) {
    return {
      kind: "tranquilo",
      level: "verde",
      phrase: `Hoy y esta noche: sin riesgos para tus ${cropShortName}. Lo más frío: ${formatTempC(details.s1.t_min_2m)} a las ${formatHourAmPm(details.s1.t_min_hour_pe)}`,
    };
  }
  if (top.kind === "helada") {
    return { kind: "helada", level: details.s1.level, phrase: frostHeadline(districtName, details) };
  }
  if (top.kind === "hongo") {
    return {
      kind: "hongo",
      level: details.s2.level,
      phrase: `${details.s2.pathogen} en ${districtName}: ${SEMAFORO_LABEL[details.s2.level].toLowerCase()}. ${details.s2.streak_hours} h seguidas de humedad alta en los próximos 3 días.`,
    };
  }
  return {
    kind: "lluvia",
    level: rainLvl,
    phrase:
      rainLvl === "rojo"
        ? `Lluvia fuerte hoy en ${districtName}: hasta ${formatInt(rainPeak)} % de chance. Protege tu cultivo.`
        : `Posible lluvia hoy en ${districtName}: hasta ${formatInt(rainPeak)} % de chance. Hay que estar atento.`,
  };
}

export function heroPhrase(districtName: string, details: SemaforoDetails, todayHours: ForecastHour[] = [], cropShortName = "cultivos") {
  return mainRiskCard(districtName, details, todayHours, cropShortName).phrase;
}

function RANK(level: Level) {
  return level === "rojo" ? 2 : level === "amarillo" ? 1 : 0;
}

export function frostAdvice(details: SemaforoDetails) {
  const th = CROP_THRESHOLDS[details.crop_id as CropId];
  const x = th.frostDamageC;
  const t = details.s1.t_min_2m;
  if (t > x) {
    return `Se daña bajo ${formatTempC(x)}. Esta noche llega a ${formatTempC(t)}: aún faltan ${formatInt(t - x)} °C.`;
  }
  return `Se daña bajo ${formatTempC(x)}. Esta noche llega a ${formatTempC(t)}: está en zona de daño.`;
}

export function pathogenAdvice(details: SemaforoDetails) {
  const base = `${details.s2.pathogen}: ${formatInt(details.s2.streak_hours)} horas seguidas de humedad alta en los próximos 3 días. ${SEMAFORO_LABEL[details.s2.level]}.`;
  if (details.s2.rain_flag) {
    return `${base} Posible lluvia en 24 h: el producto de contacto se puede lavar.`;
  }
  return base;
}

export function levelChipLabel(_kind: "s1" | "s2", level: Level) {
  return SEMAFORO_LABEL[level];
}

export function topLevel(details: SemaforoDetails): Level {
  return highestLevel(details.s1.level, details.s2.level);
}
