import { CROP_THRESHOLDS } from "@/lib/crop-thresholds";
import { SEMAFORO_LABEL } from "@/lib/glossary";
import { formatHourAmPm, formatInt, formatTempC } from "@/lib/format";
import { highestLevel } from "@/lib/message";
import type { CropId } from "@/lib/crops";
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
