import type { AlertRulesTemplate } from "@/lib/alert-rules";
import type { CropId } from "@/lib/crops";

export const ALERT_DRAFT_KEY = "ak-alert-draft-v1";

export type AlertDraft = {
  mode: "recomendado" | "personalizado";
  rules: AlertRulesTemplate;
  nickname: string;
  districtId: string;
  cropId: CropId | string;
};

export function readAlertDraft(): AlertDraft | null {
  try {
    const raw = localStorage.getItem(ALERT_DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AlertDraft;
  } catch {
    return null;
  }
}

export function writeAlertDraft(draft: AlertDraft) {
  localStorage.setItem(ALERT_DRAFT_KEY, JSON.stringify(draft));
}

export function clearAlertDraft() {
  localStorage.removeItem(ALERT_DRAFT_KEY);
}
