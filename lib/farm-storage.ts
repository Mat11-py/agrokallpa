import { clearAlertDraft } from "@/lib/alert-draft";
import { getCrop, type CropId } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";

const KEY = "agrokallpa.farm";
const ONBOARDED = "agrokallpa.onboarded";
const NICK = "agrokallpa.nickname";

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

export function clearFarmSelection() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(KEY);
}

export function readOnboarded() {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(ONBOARDED) === "1";
}

export function writeOnboarded() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ONBOARDED, "1");
}

export function clearOnboarded() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(ONBOARDED);
}

export function writeLocalNickname(nick: string) {
  if (typeof window === "undefined") return;
  const t = nick.trim();
  if (!t) window.localStorage.removeItem(NICK);
  else window.localStorage.setItem(NICK, t);
}

export function readLocalNickname() {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(NICK) || "";
}

/** Borra chacra, onboarded, apodo local y borrador de avisos. */
export function clearLocalSession() {
  if (typeof window === "undefined") return;
  const keys: string[] = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const k = window.localStorage.key(i);
    if (k?.startsWith("agrokallpa.")) keys.push(k);
  }
  for (const k of keys) window.localStorage.removeItem(k);
  clearAlertDraft();
}
