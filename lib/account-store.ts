import { randomBytes } from "crypto";
import type { AlertRulesTemplate } from "@/lib/alert-rules";
import {
  applyRecommendedTipos,
  clampAlertRules,
  horaResumenFromTemplate,
  recommendedRules,
  RESUMEN_HORAS,
  snapResumenHora,
} from "@/lib/alert-rules";
import { adminSupabase } from "@/lib/supabase/admin";

export type AlertPrefsDraft = {
  mode: "recomendado" | "personalizado";
  helada: number | null;
  hora: string;
  inmediato: boolean;
  promptText?: string | null;
  rules?: AlertRulesTemplate | null;
};

export type AccountSnapshot = {
  telegramId: number;
  nickname: string | null;
  farm: {
    id: string;
    districtId: string;
    cropId: string;
    name: string;
  } | null;
  prefs: AlertPrefsDraft | null;
};

const ALLOWED_HOURS = new Set<string>(RESUMEN_HORAS);

export function normalizeHora(hora: string | undefined | null) {
  if (hora && ALLOWED_HOURS.has(hora)) return hora;
  return snapResumenHora(hora).hora;
}

export async function ensureProfile(telegramId: number, nickname: string | null) {
  const sb = adminSupabase();
  const { error } = await sb.from("profiles").upsert(
    {
      telegram_id: telegramId,
      nickname,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "telegram_id" },
  );
  if (error) throw error;
}

export async function upsertPrimaryFarm(
  telegramId: number,
  districtId: string,
  cropId: string,
  name = "Mi chacra",
) {
  const sb = adminSupabase();
  const { data: existing } = await sb
    .from("farms")
    .select("id")
    .eq("telegram_id", telegramId)
    .eq("is_primary", true)
    .maybeSingle();

  let farmId = existing?.id as string | undefined;
  if (farmId) {
    const { error } = await sb
      .from("farms")
      .update({ district_id: districtId, crop_id: cropId, name })
      .eq("id", farmId);
    if (error) throw error;
  } else {
    const { data, error } = await sb
      .from("farms")
      .insert({
        telegram_id: telegramId,
        district_id: districtId,
        crop_id: cropId,
        name,
        is_primary: true,
      })
      .select("id")
      .single();
    if (error) throw error;
    farmId = data.id;
  }

  await sb.from("subscriptions").upsert(
    {
      chat_id: telegramId,
      district_id: districtId,
      crop_id: cropId,
      active: true,
    },
    { onConflict: "chat_id,district_id,crop_id" },
  );

  return farmId!;
}

export async function upsertPrefs(farmId: string, prefs: AlertPrefsDraft) {
  const sb = adminSupabase();
  let rules: AlertRulesTemplate;
  try {
    if (prefs.rules) {
      const clamped = clampAlertRules(prefs.rules);
      rules = prefs.mode === "personalizado" ? clamped : applyRecommendedTipos(clamped);
    } else {
      rules = {
        ...recommendedRules(),
        resumen: {
          ...recommendedRules().resumen,
          hora: normalizeHora(prefs.hora) as AlertRulesTemplate["resumen"]["hora"],
        },
        inmediato: prefs.inmediato,
      };
    }
  } catch {
    rules = recommendedRules();
  }
  const hora = normalizeHora(horaResumenFromTemplate(rules));
  const { error } = await sb.from("alert_prefs").upsert(
    {
      farm_id: farmId,
      mode: prefs.mode,
      helada_umbral_c: prefs.mode === "personalizado" ? prefs.helada : null,
      hora_resumen: hora,
      inmediato: rules.inmediato,
      prompt_text: null,
      rules_json: rules,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "farm_id" },
  );
  if (error) throw error;
}

export async function loadAccount(telegramId: number): Promise<AccountSnapshot> {
  const sb = adminSupabase();
  const { data: profile } = await sb
    .from("profiles")
    .select("telegram_id, nickname")
    .eq("telegram_id", telegramId)
    .maybeSingle();
  const { data: farm } = await sb
    .from("farms")
    .select("id, district_id, crop_id, name")
    .eq("telegram_id", telegramId)
    .eq("is_primary", true)
    .maybeSingle();
  let prefs: AlertPrefsDraft | null = null;
  if (farm?.id) {
    const { data } = await sb.from("alert_prefs").select("*").eq("farm_id", farm.id).maybeSingle();
    if (data) {
      prefs = {
        mode: data.mode as "recomendado" | "personalizado",
        helada: data.helada_umbral_c === null ? null : Number(data.helada_umbral_c),
        hora: normalizeHora(data.hora_resumen as string),
        inmediato: Boolean(data.inmediato),
        promptText: (data.prompt_text as string | null) ?? null,
        rules: (data.rules_json as AlertRulesTemplate | null) ?? null,
      };
    }
  }
  return {
    telegramId,
    nickname: profile?.nickname ?? null,
    farm: farm
      ? {
          id: farm.id,
          districtId: farm.district_id,
          cropId: farm.crop_id,
          name: farm.name,
        }
      : null,
    prefs,
  };
}

export async function saveAccount(
  telegramId: number,
  input: {
    nickname: string | null;
    districtId: string;
    cropId: string;
    prefs: AlertPrefsDraft;
  },
) {
  await ensureProfile(telegramId, input.nickname);
  const farmId = await upsertPrimaryFarm(telegramId, input.districtId, input.cropId);
  await upsertPrefs(farmId, input.prefs);
  return loadAccount(telegramId);
}

export async function deleteAccount(telegramId: number) {
  const sb = adminSupabase();
  await sb.from("subscriptions").delete().eq("chat_id", telegramId);
  await sb.from("profiles").delete().eq("telegram_id", telegramId);
}

export type LinkDraft = {
  nickname: string | null;
  districtId: string;
  cropId: string;
  prefs: AlertPrefsDraft;
};

export async function createLinkCode(draft: LinkDraft) {
  const sb = adminSupabase();
  const code = randomBytes(8).toString("hex");
  const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const { error } = await sb.from("link_codes").insert({
    code,
    district_id: draft.districtId,
    crop_id: draft.cropId,
    nickname: draft.nickname,
    draft,
    expires_at: expires,
  });
  if (error) throw error;
  return code;
}

export async function getLinkCode(code: string) {
  const sb = adminSupabase();
  const { data, error } = await sb.from("link_codes").select("*").eq("code", code).maybeSingle();
  if (error) throw error;
  return data;
}

export async function consumeLinkCode(code: string, telegramId: number, nicknameFromTg: string | null) {
  const sb = adminSupabase();
  const row = await getLinkCode(code);
  if (!row) return { ok: false as const, reason: "Código no encontrado." };
  if (row.consumed_at) {
    if (row.consumed_by === telegramId) return { ok: true as const, reused: true };
    return { ok: false as const, reason: "Ese código ya se usó." };
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return { ok: false as const, reason: "Ese código venció. Genera otro desde la web." };
  }
  const draft = (row.draft as LinkDraft | null) ?? {
    nickname: row.nickname,
    districtId: row.district_id,
    cropId: row.crop_id,
    prefs: { mode: "recomendado" as const, helada: null, hora: "18:00", inmediato: true },
  };
  const nick = draft.nickname || nicknameFromTg;
  await saveAccount(telegramId, {
    nickname: nick,
    districtId: draft.districtId,
    cropId: draft.cropId,
    prefs: draft.prefs,
  });
  const { error } = await sb
    .from("link_codes")
    .update({ consumed_at: new Date().toISOString(), consumed_by: telegramId })
    .eq("code", code)
    .is("consumed_at", null);
  if (error) throw error;
  return { ok: true as const, reused: false, draft };
}
