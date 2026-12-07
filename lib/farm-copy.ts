import { SEMAFORO_LABEL } from "@/lib/glossary";
import { formatHourAmPm, formatInt, formatTempC } from "@/lib/format";
import { highestLevel } from "@/lib/message";
import type { Level, SemaforoDetails } from "@/lib/types";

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

export function heroPhrase(districtName: string, details: SemaforoDetails) {
  const top = highestLevel(details.s1.level, details.s2.level);
  if (top === details.s1.level || RANK(details.s1.level) >= RANK(details.s2.level)) {
    return frostHeadline(districtName, details);
  }
  return `${details.s2.pathogen} en ${districtName}: ${SEMAFORO_LABEL[details.s2.level].toLowerCase()}. ${details.s2.streak_hours} h seguidas de humedad alta en los próximos 3 días.`;
}

function RANK(level: Level) {
  return level === "rojo" ? 2 : level === "amarillo" ? 1 : 0;
}

export function frostAdvice(details: SemaforoDetails) {
  const crop = details.crop_name.toLowerCase();
  const canopy = details.s1.t_canopy;
  if (details.crop_id === "papa" || details.crop_id === "flores") {
    const leaf = canopy === null ? details.s1.t_min_2m - 1.8 : canopy;
    if (leaf > -1) {
      return `La ${crop.includes("papa") ? "papa" : "flor"} se daña si las hojas bajan de −1 °C. Esta noche no llegarán (${formatTempC(leaf)} en las hojas).`;
    }
    return `Las hojas pueden bajar a ${formatTempC(leaf)}. Cubre almácigos y protege lo más sensible.`;
  }
  if (details.s1.t_min_2m >= 7) {
    return `La palta se afecta bajo 7 °C. Esta noche llega a ${formatTempC(details.s1.t_min_2m)}.`;
  }
  return `La palta puede sufrir bajo 7 °C. Esta noche: ${formatTempC(details.s1.t_min_2m)}.`;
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
