import { z } from "zod";

export const AlertRuleSchema = z.object({
  tipo: z.enum(["helada", "hongo", "lluvia", "viento"]),
  avisar_desde: z.enum(["atento", "peligro"]),
  umbral: z.number().optional(),
});

export const AlertRulesTemplateSchema = z.object({
  rules: z.array(AlertRuleSchema).max(8),
  resumen: z.object({
    hora: z.enum(["05", "06", "17", "18", "19", "20"]),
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

export function clampAlertRules(raw: unknown): AlertRulesTemplate {
  const parsed = AlertRulesTemplateSchema.parse(raw);
  return {
    ...parsed,
    rules: parsed.rules.map((rule) => {
      if (rule.umbral == null) return rule;
      const range = RANGES[rule.tipo];
      if (!range) return { ...rule, umbral: undefined };
      const umbral = Math.min(range.max, Math.max(range.min, rule.umbral));
      return { ...rule, umbral };
    }),
  };
}

export function recommendedRules(): AlertRulesTemplate {
  return {
    rules: [
      { tipo: "helada", avisar_desde: "atento" },
      { tipo: "hongo", avisar_desde: "atento" },
    ],
    resumen: { hora: "18", activo: true },
    inmediato: true,
    no_atendido: [],
  };
}

export function horaResumenFromTemplate(t: AlertRulesTemplate) {
  return `${t.resumen.hora}:00`;
}
