import { renderToBuffer } from "@react-pdf/renderer";
import QRCode from "qrcode";
import { CROP_THRESHOLDS } from "@/lib/crop-thresholds";
import { CROP_IDS, getCrop, type CropId } from "@/lib/crops";
import { DISTRICT_IDS, getDistrict } from "@/lib/districts";
import { mainRiskCard, pathogenAdvice, rainLevelToday } from "@/lib/farm-copy";
import {
  buildDayWindows,
  computeHourRisks,
  rainWindow,
  riskOf,
  summarizeWindow,
} from "@/lib/forecast-day";
import { formatHourAmPm, formatPercent, formatTempC, rainPercent } from "@/lib/format";
import { SEMAFORO_LABEL } from "@/lib/glossary";
import { loadLatestConsult } from "@/lib/load-consult";
import { ReportPdfDocument } from "@/lib/report-pdf";
import { shareUrl } from "@/lib/share";

export const runtime = "nodejs";

function dateStampPe(iso: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function updatedLabel(iso: string) {
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const d = searchParams.get("d") || "";
  const c = (searchParams.get("c") || "") as CropId;
  if (!DISTRICT_IDS.has(d) || !CROP_IDS.has(c)) {
    return Response.json({ error: "Distrito o cultivo inválido." }, { status: 400 });
  }

  const loaded = await loadLatestConsult();
  if (!loaded.ok) {
    return Response.json({ error: loaded.reason }, { status: 503 });
  }

  const district = getDistrict(d);
  const crop = getCrop(c);
  const { bundle } = loaded;
  const sem = bundle.semaforos.find((r) => r.district_id === d && r.crop_id === c);
  if (!sem) {
    return Response.json({ error: "Sin semáforo para esta chacra." }, { status: 404 });
  }

  const hours = bundle.forecasts.filter((h) => h.district_id === d);
  const nowMs = Date.now();
  const windows = buildDayWindows(hours, nowMs).slice(0, 3);
  const risks = computeHourRisks(hours, c, bundle.run.created_at);
  const today = windows[0]?.hours ?? [];
  const short = CROP_THRESHOLDS[c].shortName;
  const main = mainRiskCard(district.name, sem.details, today, short);
  const rainLvl = rainLevelToday(today);

  const dayRows = windows.map((w) => {
    const summary = summarizeWindow(w.hours, risks);
    return {
      name: w.name,
      tMin: formatTempC(summary.tMin),
      tMax: formatTempC(summary.tMax),
      rain: formatPercent(summary.rainMax),
      risk: SEMAFORO_LABEL[summary.risk],
    };
  });

  const riskHours: string[] = [];
  for (const h of hours.slice(0, 72)) {
    const r = riskOf(risks, h);
    if (r.level === "verde") continue;
    const bits: string[] = [];
    if (r.frost !== "verde") bits.push(`helada ${SEMAFORO_LABEL[r.frost]}`);
    if (r.fungus !== "verde") bits.push(`${sem.details.s2.pathogen} ${SEMAFORO_LABEL[r.fungus]}`);
    if (!bits.length) continue;
    riskHours.push(`${formatHourAmPm(h.valid_utc)} · ${bits.join(" · ")}`);
    if (riskHours.length >= 12) break;
  }

  const url = shareUrl(d, c);
  const qrDataUrl = await QRCode.toDataURL(url, { margin: 1, width: 180 });

  const rainBand = rainWindow(today);
  let rainPhrase = "Sin franja clara de lluvia probable hoy.";
  if (rainBand) {
    const startH = formatHourAmPm(today[rainBand.start].valid_utc);
    const endH = formatHourAmPm(today[rainBand.end].valid_utc);
    const pct = formatPercent(rainPercent(today[rainBand.peak].precip_prob));
    rainPhrase =
      rainBand.start === rainBand.end
        ? `Lluvia más probable a las ${startH} (${pct}).`
        : `Lluvia más probable entre ${startH} y ${endH} (${pct}).`;
  }

  const buffer = await renderToBuffer(
    <ReportPdfDocument
      districtName={district.name}
      cropName={crop.name}
      updatedLabel={`Actualizado ${updatedLabel(bundle.run.created_at)}`}
      levels={[
        { label: "Principal", level: main.level, phrase: main.phrase },
        {
          label: "Helada (esta noche)",
          level: sem.details.s1.level,
          phrase: `Lo más frío ${formatTempC(sem.details.s1.t_min_2m)} a las ${formatHourAmPm(sem.details.s1.t_min_hour_pe)}.`,
        },
        {
          label: sem.details.s2.pathogen,
          level: sem.details.s2.level,
          phrase: pathogenAdvice(sem.details),
        },
        {
          label: "Lluvia (hoy)",
          level: rainLvl,
          phrase: rainPhrase,
        },
      ]}
      days={dayRows}
      riskHours={riskHours}
      qrDataUrl={qrDataUrl}
      shareUrl={url}
    />,
  );

  const stamp = dateStampPe(bundle.run.created_at);
  const filename = `AgroKallpa-${district.id}-${crop.id}-${stamp}.pdf`;

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
