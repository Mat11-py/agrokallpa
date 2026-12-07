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
    lines.push("Posible lluvia en 24 h: el producto de contacto se puede lavar.");
  }
  lines.push("Umbrales referenciales. Más info: agrokallpa.vercel.app");
  return lines.join("\n");
}

function collectNumbers(value: unknown, out: number[]) {
  if (typeof value === "number" && Number.isFinite(value)) {
    out.push(value);
    return;
  }
  if (typeof value === "string") {
    for (const match of value.matchAll(/-?\d+(?:[.,]\d+)?/g)) {
      out.push(Number(match[0].replace(",", ".")));
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectNumbers(item, out);
    return;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value)) collectNumbers(item, out);
  }
}

export function validateAlertText(text: string, details: SemaforoDetails, top: Level) {
  if (!text || text.length > 700) return false;
  const lines = text.trim().split(/\n+/);
  if (lines.length > 6) return false;
  if (!text.trim().startsWith(EMOJI[top])) return false;
  if (/fumig|dosis|producto/i.test(text)) return false;
  const allowed: number[] = [];
  collectNumbers(details, allowed);
  const found = [...text.matchAll(/-?\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(",", ".")));
  return found.every((num) => allowed.some((ok) => Math.abs(ok - num) <= 0.05));
}

export const GROQ_SYSTEM =
  "Redacta en español llano una alerta de máximo 6 líneas para un productor. Usa SOLO las cifras del JSON, sin redondear distinto ni agregar números. No recomiendes productos, dosis ni fumigación. Empieza con el emoji del nivel más alto (🟢/🟡/🔴). Incluye la mínima esperada, la hora, la racha de humedad y, si existen, las etiquetas de cielo despejado y lluvia. Cierra con: 'Umbrales referenciales. Más info: agrokallpa.vercel.app'.";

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
            content: JSON.stringify({
              distrito: opts.districtName,
              nivel_mas_alto: top,
              ...opts.details,
            }),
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
