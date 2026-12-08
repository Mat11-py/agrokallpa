import { clampAlertRules, AlertRulesTemplateSchema, RESUMEN_HORAS } from "@/lib/alert-rules";
import { readSession } from "@/lib/account-session";
import { clientIp, rateLimit } from "@/lib/ip-rate-limit";

export const maxDuration = 15;

const HORAS_LIST = RESUMEN_HORAS.join("|");

const SYSTEM = `Eres el intérprete de alertas de AgroKallpa (Áncash, Perú).
Devuelve SOLO JSON válido según esta plantilla:
{
  "rules": [{"tipo":"helada"|"hongo"|"lluvia"|"viento","avisar_desde":"atento"|"peligro","umbral"?:number}],
  "resumen": {"hora":"HH:MM","activo":boolean},
  "inmediato": boolean,
  "no_atendido": string[]
}
Reglas:
- Solo esos tipos. Nada de productos, dosis ni fumigación.
- Umbrales: helada -3..5 °C hojas; hongo 4..12 h; lluvia 40..90 %; viento 4..12 m/s.
- "resumen.hora" debe ser HH:MM entre 05:00 y 21:00 en pasos de 30 minutos (ej. "07:30", "18:00"). Valores permitidos: ${HORAS_LIST}.
- Respeta la hora que pide el productor. Si pide una hora que no es múltiplo de 30 min, elige la más cercana y añade en no_atendido: "Pediste X; lo más cercano es Y." Nunca cambies la hora en silencio.
- Lo que no encaje va a no_atendido en texto corto.
- No inventes campos. Español llano.`;

async function callGroq(prompt: string, userText: string) {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "openai/gpt-oss-120b",
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: prompt },
        { role: "user", content: userText },
      ],
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return json.choices?.[0]?.message?.content?.trim() || null;
}

function tryParse(raw: string) {
  const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  return clampAlertRules(JSON.parse(cleaned));
}

export async function POST(request: Request) {
  const session = await readSession();
  if (!session) {
    const limited = rateLimit(`interpret:${clientIp(request)}`, 10, 60 * 60 * 1000);
    if (!limited.ok) {
      return Response.json(
        { error: "Demasiados intentos. Espera un rato o conecta tu cuenta." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
      );
    }
  }

  let body: { text?: string; cropName?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON inválido." }, { status: 400 });
  }
  const text = (body.text ?? "").trim().slice(0, 500);
  if (text.length < 4) {
    return Response.json({ error: "Escribe con tus palabras qué quieres que te avisemos." }, { status: 400 });
  }

  const userPayload = JSON.stringify({
    pedido: text,
    cultivo: body.cropName || "cultivo",
  });

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const content = await callGroq(SYSTEM, userPayload);
      if (!content) continue;
      const rules = tryParse(content);
      AlertRulesTemplateSchema.parse(rules);
      return Response.json({ rules });
    } catch {
      /* retry */
    }
  }

  return Response.json(
    { error: "No entendimos bien, ¿puedes decirlo de otra forma?" },
    { status: 422 },
  );
}
