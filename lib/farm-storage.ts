import { getCrop, type CropId } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";

const KEY = "agrokallpa.farm";

export type FarmSelection = {
  districtId: string;
  cropId: CropId;
};

export function readFarmSelection(): FarmSelection | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { districtId?: string; cropId?: string };
    return {
      districtId: getDistrict(parsed.districtId).id,
      cropId: getCrop(parsed.cropId).id,
    };
  } catch {
    return null;
  }
}

export function writeFarmSelection(selection: FarmSelection) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify(selection));
}

export function readOnboarded() {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem("agrokallpa.onboarded") === "1";
}

export function writeOnboarded() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem("agrokallpa.onboarded", "1");
}
