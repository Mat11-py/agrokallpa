import type { CropId } from "@/lib/crops";

/** Umbrales alineados con pipeline/config/crops.json (rules.py). */
export const CROP_THRESHOLDS: Record<
  CropId,
  {
    frostDamageC: number;
    frostWatchC: number;
    fungusHoursWatch: number;
    fungusHoursDanger: number;
    shortName: string;
  }
> = {
  papa: {
    frostDamageC: -1,
    frostWatchC: 3.5,
    fungusHoursWatch: 5,
    fungusHoursDanger: 8,
    shortName: "papas",
  },
  flores: {
    frostDamageC: 0,
    frostWatchC: 4,
    fungusHoursWatch: 6,
    fungusHoursDanger: 10,
    shortName: "flores",
  },
  palta: {
    frostDamageC: 7,
    frostWatchC: 7,
    fungusHoursWatch: 6,
    fungusHoursDanger: 10,
    shortName: "paltas",
  },
};
