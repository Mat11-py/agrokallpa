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

const RESUMEN_HORA_SET = new Set<string>(RESUMEN_HORAS);

export const ResumenHoraSchema = z
  .string()
  .regex(/^((0[5-9]|1[0-9]|20):(00|30)|21:00)$/, "Hora inválida")
  .refine((v) => RESUMEN_HORA_SET.has(v), "Hora fuera de rango");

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
  }),
  inmediato: z.boolean(),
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
  const original = hm && hm[2] != null ? `${String(Number(hm[1])).padStart(2, "0")}:${hm[2]}` : `${String(Number(hm![1])).padStart(2, "0")}:00`;
  const snappedFrom = original !== hora ? original : null;
  return { hora, snappedFrom };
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
  draft.resumen = resumenIn;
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

function formatHoraPedido(hhmm: string) {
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
    resumen: { hora: "18:00", activo: true },
    inmediato: true,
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
