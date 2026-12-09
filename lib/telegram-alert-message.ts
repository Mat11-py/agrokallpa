import { SEMAFORO_LABEL } from "@/lib/glossary";
import { dayKeyPe, dayLabelPe, formatHourAmPm, formatPercent, formatTempC, rainPercent } from "@/lib/format";
import type { AlertRulesTemplate } from "@/lib/alert-rules";
import type { SemaforoDetails } from "@/lib/types";
import type { ForecastHour } from "@/lib/types";
import type { Level } from "@/lib/types";

const EMOJI = { verde: "🟢", amarillo: "🟡", rojo: "🔴" } as const;
const RANK: Record<Level, number> = { verde: 0, amarillo: 1, rojo: 2 };

function windWord(ms: number) {
  if (ms < 1.5) return "calma";
  if (ms < 4) return "suave";
  if (ms < 7) return "moderado";
  return "fuerte";
}

function formatRangeLabel(startIso: string, endIso: string) {
  const startLabel = formatHourAmPm(startIso);
  const endLabel = formatHourAmPm(endIso);
  const startDay = dayLabelPe(startIso).toLowerCase();
  const endDay = dayLabelPe(endIso).toLowerCase();
  if (dayKeyPe(startIso) === dayKeyPe(endIso)) {
    return `${startDay} ${startLabel} a ${endLabel}`;
  }
  return `${startDay} ${startLabel} a ${endDay} ${endLabel}`;
}

/** Nivel general = el más alto entre las reglas incluidas (helada/hongo/lluvia/viento). */
export function alertTopLevel(
  details: SemaforoDetails,
  rules: AlertRulesTemplate,
  hours?: ForecastHour[],
): Level {
  const want = new Set(rules.rules.map((r) => r.tipo));
  if (want.size === 0) {
    want.add("helada");
    want.add("hongo");
  }
  let top: Level = "verde";
  const bump = (l: Level) => {
    if (RANK[l] > RANK[top]) top = l;
  };
  if (want.has("helada")) bump(details.s1.level);
  if (want.has("hongo")) bump(details.s2.level);
  if (want.has("lluvia") && hours?.length) {
    const peak = Math.max(0, ...hours.map((h) => rainPercent(h.precip_prob)));
    bump(peak >= 70 ? "rojo" : peak >= 40 ? "amarillo" : "verde");
  }
  if (want.has("viento") && hours?.length) {
    const avg = hours.reduce((s, h) => s + Math.hypot(h.u, h.v), 0) / hours.length;
    bump(avg >= 7 ? "rojo" : avg >= 4 ? "amarillo" : "verde");
  }
  return top;
}

export function buildTelegramAlertMessage(opts: {
  districtId: string;
  districtName: string;
  cropId: string;
  details: SemaforoDetails;
  rules: AlertRulesTemplate;
  hours?: ForecastHour[];
  shortPhrase?: string;
  nickname?: string | null;
}) {
  const { details, rules, districtId, districtName } = opts;
  const top = alertTopLevel(details, rules, opts.hours);
  const phrase =
    opts.shortPhrase ||
    (top === "verde"
      ? "todo tranquilo por ahora"
      : top === "amarillo"
        ? "hay que estar atento esta noche"
        : "protege tu cultivo esta tarde");

  const nick = opts.nickname?.trim();
  const lines = [
    ...(nick ? [`Hola, ${nick}.`] : []),
    `🌱 AgroKallpa · ${districtName} · ${details.crop_name}`,
    `${EMOJI[top]} ${SEMAFORO_LABEL[top]}: ${phrase}`,
    "",
  ];

  const want = new Set(rules.rules.map((r) => r.tipo));
  if (want.has("helada") || rules.rules.length === 0) {
    const hojas =
      details.s1.t_canopy == null ? "" : ` (hojas ${formatTempC(details.s1.t_canopy)})`;
    lines.push(
      `❄️ Helada: ${SEMAFORO_LABEL[details.s1.level]} — lo más frío ${formatTempC(details.s1.t_min_2m)} a las ${formatHourAmPm(details.s1.t_min_hour_pe)}${hojas}`,
    );
  }
  if (want.has("hongo") || rules.rules.length === 0) {
    const streak =
      details.s2.streak_hours === 1
        ? "1 hora seguida"
        : `${details.s2.streak_hours} horas seguidas`;
    lines.push(
      `🍄 ${details.s2.pathogen}: ${SEMAFORO_LABEL[details.s2.level]} — ${streak} de humedad`,
    );
  }
  if (want.has("lluvia") && opts.hours?.length) {
    let peak = 0;
    let start = opts.hours[0];
    let end = opts.hours[0];
    const rainy = opts.hours.filter((h) => rainPercent(h.precip_prob) >= 50);
    if (rainy.length) {
      start = rainy[0];
      end = rainy[rainy.length - 1];
      peak = Math.max(...rainy.map((h) => rainPercent(h.precip_prob)));
    } else {
      for (const h of opts.hours) {
        const p = rainPercent(h.precip_prob);
        if (p >= peak) {
          peak = p;
          start = h;
          end = h;
        }
      }
    }
    const rainLevel = peak >= 70 ? "rojo" : peak >= 40 ? "amarillo" : "verde";
    lines.push(
      `🌧️ Lluvia: ${SEMAFORO_LABEL[rainLevel]} — ${formatPercent(peak)} entre ${formatRangeLabel(start.valid_utc, end.valid_utc)}`,
    );
  }
  if (want.has("viento") && opts.hours?.length) {
    const avg = opts.hours.reduce((s, h) => s + Math.hypot(h.u, h.v), 0) / opts.hours.length;
    const windLevel = avg >= 7 ? "rojo" : avg >= 4 ? "amarillo" : "verde";
    lines.push(`💨 Viento: ${SEMAFORO_LABEL[windLevel]} — ${windWord(avg)}`);
  }

  lines.push("");
  lines.push(`Ver detalle: agrokallpa.vercel.app/?d=${districtId}&c=${opts.cropId}`);
  return lines.join("\n");
}
