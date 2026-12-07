import type { Level, SemaforoDetails } from "@/lib/types";

const RANK: Record<Level, number> = { verde: 0, amarillo: 1, rojo: 2 };
const EMOJI: Record<Level, string> = { verde: "🟢", amarillo: "🟡", rojo: "🔴" };
const S2_WORD: Record<Level, string> = { verde: "bajo", amarillo: "vigilancia", rojo: "riesgo alto" };

export function highestLevel(s1: Level, s2: Level): Level {
  return RANK[s1] >= RANK[s2] ? s1 : s2;
}

function fmt(value: number) {
  return String(Math.round(value));
}

function hourLabel(hhmm: string) {
  const [h] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h)) return hhmm;
  if (h === 0) return "12 a. m.";
  if (h < 12) return `${h} a. m.`;
  if (h === 12) return "12 p. m.";
  return `${h - 12} p. m.`;
}

/** Payload ya redondeado para Groq (evita "11.68°C"). */
export function farmerAlertFacts(districtName: string, details: SemaforoDetails) {
  const top = highestLevel(details.s1.level, details.s2.level);
  const facts = {
    distrito: districtName,
    cultivo: details.crop_name,
    nivel_mas_alto: top,
    emoji: EMOJI[top],
    minima_aire: `${fmt(details.s1.t_min_2m)} °C`,
    hora_minima: hourLabel(details.s1.t_min_hour_pe),
    hojas:
      details.s1.t_canopy === null ? null : `${fmt(details.s1.t_canopy)} °C`,
    viento: details.s1.wind_label.toLowerCase(),
    patogeno: details.s2.pathogen,
    horas_humedad: `${details.s2.streak_hours} horas`,
    riesgo_hongo: S2_WORD[details.s2.level],
    cielo_despejado: details.s1.clear_sky
      ? "cielo despejado: más chance de helada radiativa"
      : null,
    lluvia: details.s2.rain_flag ? "posible lluvia en las próximas 24 horas" : null,
    cierre: "Más info: agrokallpa.vercel.app",
  };
  return facts;
}

export function templateMessage(districtName: string, details: SemaforoDetails) {
  const top = highestLevel(details.s1.level, details.s2.level);
  const canopy =
    details.s1.t_canopy === null ? "" : ` (en las hojas ${fmt(details.s1.t_canopy)} °C)`;
  const lines = [
    `${EMOJI[top]} AgroKallpa · ${districtName} · ${details.crop_name}`,
    `Helada: lo más frío ${fmt(details.s1.t_min_2m)} °C a las ${hourLabel(details.s1.t_min_hour_pe)}${canopy}. Viento: ${details.s1.wind_label.toLowerCase()}.`,
  ];
  if (details.s1.clear_sky) {
    lines.push("Cielo despejado: más chance de helada radiativa.");
  }
  lines.push(
    `${details.s2.pathogen}: ${details.s2.streak_hours} h seguidas de humedad alta (${S2_WORD[details.s2.level]}).`,
  );
  if (details.s2.rain_flag) {
    lines.push("Posible lluvia en las próximas 24 horas.");
  }
  lines.push("Más info: agrokallpa.vercel.app");
  return lines.join("\n");
}

function allowedRoundedNumbers(details: SemaforoDetails) {
  const nums = [
    Math.round(details.s1.t_min_2m),
    details.s2.streak_hours,
  ];
  if (details.s1.t_canopy !== null) nums.push(Math.round(details.s1.t_canopy));
  const hour = Number(details.s1.t_min_hour_pe.split(":")[0]);
  if (Number.isFinite(hour)) {
    nums.push(hour === 0 ? 12 : hour > 12 ? hour - 12 : hour);
  }
  return nums;
}

export function validateAlertText(text: string, details: SemaforoDetails, top: Level) {
  if (!text || text.length > 700) return false;
  const lines = text.trim().split(/\n+/);
  if (lines.length > 6) return false;
  if (!text.trim().startsWith(EMOJI[top])) return false;
  if (/fumig|dosis|producto/i.test(text)) return false;
  if (/umbrales referenciales/i.test(text)) return false;
  const allowed = allowedRoundedNumbers(details);
  const found = [...text.matchAll(/-?\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(",", ".")));
  return found.every((num) => {
    if (!Number.isInteger(num) && Math.abs(num - Math.round(num)) > 0.05) return false;
    const rounded = Math.round(num);
    return allowed.some((ok) => Math.abs(ok - rounded) <= 0);
  });
}

export const GROQ_SYSTEM =
  "Redacta en español llano una alerta de máximo 6 líneas para un productor. Usa SOLO las cifras ya formateadas del JSON (como '12 °C' o '6 a. m.'), sin inventar ni cambiar números. No recomiendes productos, dosis ni fumigación. Empieza con el emoji del nivel más alto. Incluye la mínima, la hora, la racha de humedad y, si existen, las frases de cielo despejado y lluvia. Cierra solo con: 'Más info: agrokallpa.vercel.app'. No escribas 'Umbrales referenciales' ni 'Etiquetas:'.";

export async function composeAlert(opts: {
  districtName: string;
  details: SemaforoDetails;
  groqKey?: string;
}): Promise<{ text: string; source: "groq" | "plantilla" }> {
  const fallback = templateMessage(opts.districtName, opts.details);
  const top = highestLevel(opts.details.s1.level, opts.details.s2.level);
  if (!opts.groqKey) return { text: fallback, source: "plantilla" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${opts.groqKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        temperature: 0.2,
        messages: [
          { role: "system", content: GROQ_SYSTEM },
          {
            role: "user",
            content: JSON.stringify(farmerAlertFacts(opts.districtName, opts.details)),
          },
        ],
      }),
    });
    if (!res.ok) return { text: fallback, source: "plantilla" };
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = json.choices?.[0]?.message?.content?.trim() ?? "";
    if (!validateAlertText(text, opts.details, top)) {
      return { text: fallback, source: "plantilla" };
    }
    return { text, source: "groq" };
  } catch {
    return { text: fallback, source: "plantilla" };
  } finally {
    clearTimeout(timer);
  }
}
