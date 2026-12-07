import type { CropId } from "@/lib/crops";
import type { ForecastHour } from "@/lib/types";
import { inNextHours, isNightPe } from "@/lib/time";

const RULES: Record<
  CropId,
  { frostLte: number; usesCanopy: boolean; tMin: number; tMax: number; rhMin: number; useDew: boolean }
> = {
  papa: { frostLte: 3.5, usesCanopy: true, tMin: 10, tMax: 20, rhMin: 90, useDew: true },
  flores: { frostLte: 4, usesCanopy: true, tMin: 10, tMax: 22, rhMin: 90, useDew: true },
  palta: { frostLte: 7, usesCanopy: false, tMin: 15, tMax: 30, rhMin: 85, useDew: false },
};

function dewPointC(tC: number, rh: number) {
  const rhC = Math.min(100, Math.max(1, rh));
  const a = 17.62;
  const b = 243.12;
  const gamma = Math.log(rhC / 100) + (a * tC) / (b + tC);
  return (b * gamma) / (a - gamma);
}

export function hourFlags(hour: ForecastHour, cropId: CropId, windowStartIso: string) {
  const rule = RULES[cropId];
  const evalT = rule.usesCanopy ? hour.t_c - 1.8 : hour.t_c;
  const frost = isNightPe(hour.valid_utc) && inNextHours(hour.valid_utc, windowStartIso, 48) && evalT <= rule.frostLte;
  const inTemp = hour.t_c >= rule.tMin && hour.t_c <= rule.tMax;
  const humid = hour.rh >= rule.rhMin;
  const dew = rule.useDew && hour.t_c - dewPointC(hour.t_c, hour.rh) <= 1.5;
  const pathogen = inNextHours(hour.valid_utc, windowStartIso, 72) && inTemp && (humid || dew);
  return { frost, pathogen };
}
