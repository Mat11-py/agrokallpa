import { z } from "zod";

/** Horas de resumen: 05:00–21:00 en pasos de 30 min. */
export const RESUMEN_HORAS = (() => {
  const out: string[] = [];
  for (let h = 5; h <= 21; h += 1) {
    const hh = String(h).padStart(2, "0");
    out.push(`${hh}:00`);
    if (h < 21) out.push(`${hh}:30`);
  }
  return out as [string, ...string[]];
})();

export type ResumenHora = (typeof RESUMEN_HORAS)[number];

/** Horas de silencio (00:00–23:30, cada 30 min). */
export const SILENCIO_HORAS = (() => {
  const out: string[] = [];
  for (let h = 0; h < 24; h += 1) {
    const hh = String(h).padStart(2, "0");
    out.push(`${hh}:00`, `${hh}:30`);
  }
  return out as [string, ...string[]];
})();

export type SilencioHora = (typeof SILENCIO_HORAS)[number];

const RESUMEN_HORA_SET = new Set<string>(RESUMEN_HORAS);
const SILENCIO_HORA_SET = new Set<string>(SILENCIO_HORAS);

export const ResumenHoraSchema = z
  .string()
  .regex(/^((0[5-9]|1[0-9]|20):(00|30)|21:00)$/, "Hora inválida")
  .refine((v) => RESUMEN_HORA_SET.has(v), "Hora fuera de rango");

export const SilencioHoraSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):(00|30)$/, "Hora de silencio inválida")
  .refine((v) => SILENCIO_HORA_SET.has(v), "Hora de silencio fuera de rango");

export const AlertRuleSchema = z.object({
  tipo: z.enum(["helada", "hongo", "lluvia", "viento"]),
  avisar_desde: z.enum(["atento", "peligro"]),
  umbral: z.number().optional(),
});

export const AlertRulesTemplateSchema = z.object({
  rules: z.array(AlertRuleSchema).max(8),
  resumen: z.object({
    hora: ResumenHoraSchema,
    activo: z.boolean(),
    solo_si_riesgo: z.boolean().default(false),
  }),
  inmediato: z.boolean(),
  peligro_siempre: z.boolean().default(true),
  silencio_desde: SilencioHoraSchema.nullable().optional(),
  silencio_hasta: SilencioHoraSchema.nullable().optional(),
  no_atendido: z.array(z.string()).default([]),
});

export type AlertRulesTemplate = z.infer<typeof AlertRulesTemplateSchema>;

const RANGES: Record<string, { min: number; max: number }> = {
  helada: { min: -3, max: 5 },
  hongo: { min: 4, max: 12 },
  lluvia: { min: 40, max: 90 },
  viento: { min: 4, max: 12 },
};

/** Normaliza "18", "18:00", "7:45" → slot de 30 min en 05:00–21:00. */
export function snapResumenHora(raw: string | undefined | null): { hora: ResumenHora; snappedFrom: string | null } {
  const text = (raw ?? "").trim();
  let minutes: number | null = null;
  const hm = text.match(/^(\d{1,2})(?::(\d{2}))?$/);
  if (hm) {
    const h = Number(hm[1]);
    const m = hm[2] != null ? Number(hm[2]) : 0;
    if (Number.isFinite(h) && Number.isFinite(m)) minutes = h * 60 + m;
  }
  if (minutes == null) {
    return { hora: "18:00", snappedFrom: text || null };
  }
  const clamped = Math.min(21 * 60, Math.max(5 * 60, minutes));
  const down = Math.floor(clamped / 30) * 30;
  const up = down + 30;
  const slot = clamped - down <= up - clamped ? down : up;
  const bounded = Math.min(21 * 60, Math.max(5 * 60, slot));
  const hora = `${String(Math.floor(bounded / 60)).padStart(2, "0")}:${bounded % 60 === 0 ? "00" : "30"}` as ResumenHora;
  const original =
    hm && hm[2] != null
      ? `${String(Number(hm[1])).padStart(2, "0")}:${hm[2]}`
      : `${String(Number(hm![1])).padStart(2, "0")}:00`;
  const snappedFrom = original !== hora ? original : null;
  return { hora, snappedFrom };
}

function snapSilencio(raw: unknown): SilencioHora | null {
  if (raw == null || raw === "") return null;
  const text = String(raw).trim();
  const hm = text.match(/^(\d{1,2}):(\d{2})$/);
  if (!hm) return null;
  const minutes = Number(hm[1]) * 60 + Number(hm[2]);
  if (!Number.isFinite(minutes)) return null;
  const slot = Math.round(minutes / 30) * 30;
  const wrapped = ((slot % (24 * 60)) + 24 * 60) % (24 * 60);
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${wrapped % 60 === 0 ? "00" : "30"}` as SilencioHora;
}

export function clampAlertRules(raw: unknown): AlertRulesTemplate {
  const draft = typeof raw === "object" && raw != null ? { ...(raw as Record<string, unknown>) } : {};
  const resumenIn =
    typeof draft.resumen === "object" && draft.resumen != null
      ? { ...(draft.resumen as Record<string, unknown>) }
      : {};
  const { hora, snappedFrom } = snapResumenHora(
    typeof resumenIn.hora === "string" || typeof resumenIn.hora === "number" ? String(resumenIn.hora) : "18:00",
  );
  resumenIn.hora = hora;
  if (resumenIn.solo_si_riesgo == null) resumenIn.solo_si_riesgo = false;
  if (resumenIn.activo == null) resumenIn.activo = true;
  draft.resumen = resumenIn;
  if (draft.peligro_siempre == null) draft.peligro_siempre = true;
  draft.silencio_desde = snapSilencio(draft.silencio_desde);
  draft.silencio_hasta = snapSilencio(draft.silencio_hasta);
  if (draft.inmediato == null) draft.inmediato = true;
  if (!Array.isArray(draft.rules)) draft.rules = recommendedRules().rules;
  if (!Array.isArray(draft.no_atendido)) draft.no_atendido = [];
  const parsed = AlertRulesTemplateSchema.parse(draft);
  const no_atendido = [...parsed.no_atendido];
  if (snappedFrom) {
    const note = `Pediste ${formatHoraPedido(snappedFrom)}; lo más cercano es ${formatHoraPedido(hora)}.`;
    if (!no_atendido.some((n) => n.includes("lo más cercano"))) no_atendido.push(note);
  }
  return {
    ...parsed,
    no_atendido,
    rules: parsed.rules.map((rule) => {
      if (rule.umbral == null) return rule;
      const range = RANGES[rule.tipo];
      if (!range) return { ...rule, umbral: undefined };
      const umbral = Math.min(range.max, Math.max(range.min, rule.umbral));
      return { ...rule, umbral };
    }),
  };
}

export function formatHoraPedido(hhmm: string) {
  const [hRaw, mRaw] = hhmm.split(":");
  const h = Number(hRaw);
  const m = Number(mRaw || "0");
  const suffix = h >= 12 ? "p. m." : "a. m.";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function recommendedRules(): AlertRulesTemplate {
  return {
    rules: [
      { tipo: "helada", avisar_desde: "atento" },
      { tipo: "hongo", avisar_desde: "atento" },
    ],
    resumen: { hora: "18:00", activo: true, solo_si_riesgo: false },
    inmediato: true,
    peligro_siempre: true,
    silencio_desde: null,
    silencio_hasta: null,
    no_atendido: [],
  };
}

/** Reglas de tipos recomendadas, conservando envío (resumen / inmediato / silencio). */
export function applyRecommendedTipos(current: AlertRulesTemplate): AlertRulesTemplate {
  const base = recommendedRules();
  return {
    ...current,
    rules: base.rules,
    no_atendido: [],
  };
}

export function horaResumenFromTemplate(t: AlertRulesTemplate) {
  return t.resumen.hora;
}

export function resumenHoraOptions(): { id: ResumenHora; label: string }[] {
  return RESUMEN_HORAS.map((id) => ({
    id,
    label: `alrededor de las ${formatHoraPedido(id)}`,
  }));
}

export function silencioHoraOptions(): { id: SilencioHora; label: string }[] {
  return SILENCIO_HORAS.map((id) => ({
    id,
    label: formatHoraPedido(id),
  }));
}

export const UMBRAL_RANGE: Record<
  AlertRulesTemplate["rules"][number]["tipo"],
  { min: number; max: number; unit: string }
> = {
  helada: { min: -3, max: 5, unit: "°C" },
  hongo: { min: 4, max: 12, unit: "h" },
  lluvia: { min: 40, max: 90, unit: "%" },
  viento: { min: 4, max: 12, unit: "m/s" },
};
