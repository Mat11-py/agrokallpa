import { SEMAFORO_LABEL } from "@/lib/glossary";
import { formatHourAmPm, formatInt, formatTempC, rainPercent } from "@/lib/format";
import { highestLevel } from "@/lib/message";
import type { AlertRulesTemplate } from "@/lib/alert-rules";
import type { SemaforoDetails } from "@/lib/types";
import type { ForecastHour } from "@/lib/types";

const EMOJI = { verde: "🟢", amarillo: "🟡", rojo: "🔴" } as const;

function windWord(ms: number) {
  if (ms < 1.5) return "calma";
  if (ms < 4) return "suave";
  if (ms < 7) return "moderado";
  return "fuerte";
}

export function buildTelegramAlertMessage(opts: {
  districtId: string;
  districtName: string;
  cropId: string;
  details: SemaforoDetails;
  rules: AlertRulesTemplate;
  hours?: ForecastHour[];
  shortPhrase?: string;
}) {
  const { details, rules, districtId, districtName } = opts;
  const top = highestLevel(details.s1.level, details.s2.level);
  const phrase =
    opts.shortPhrase ||
    (top === "verde"
      ? "todo tranquilo por ahora"
      : top === "amarillo"
        ? "hay que estar atento esta noche"
        : "protege tu cultivo esta tarde");

  const lines = [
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
    lines.push(
      `🍄 ${details.s2.pathogen}: ${SEMAFORO_LABEL[details.s2.level]} — ${details.s2.streak_hours} horas húmedas seguidas`,
    );
  }
  if (want.has("lluvia") && opts.hours?.length) {
    let peak = 0;
    let start = opts.hours[0];
    let end = opts.hours[0];
    for (const h of opts.hours) {
      const p = rainPercent(h.precip_prob);
      if (p >= peak) {
        peak = p;
        end = h;
        if (p === peak) start = start || h;
      }
    }
    const rainy = opts.hours.filter((h) => rainPercent(h.precip_prob) >= 50);
    if (rainy.length) {
      start = rainy[0];
      end = rainy[rainy.length - 1];
      peak = Math.max(...rainy.map((h) => rainPercent(h.precip_prob)));
    }
    const rainLevel = peak >= 70 ? "rojo" : peak >= 40 ? "amarillo" : "verde";
    lines.push(
      `🌧️ Lluvia: ${SEMAFORO_LABEL[rainLevel]} — ${formatInt(peak)} % entre ${formatHourAmPm(start.valid_utc)} y ${formatHourAmPm(end.valid_utc)}`,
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
