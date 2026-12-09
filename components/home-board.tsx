"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AlertsModal } from "@/components/alerts-modal";
import { CordilleraBg } from "@/components/cordillera-bg";
import { useFarm } from "@/components/farm-provider";
import { HelpTip } from "@/components/help-tip";
import { IconFrost, IconLeaf, LevelIcon } from "@/components/icons";
import { FrostThermometer, FungusBar } from "@/components/risk-gauges";
import { ShareButton } from "@/components/share-button";
import { CROP_THRESHOLDS } from "@/lib/crop-thresholds";
import { mainRiskCard, pathogenAdvice, rainInfoToday } from "@/lib/farm-copy";
import {
  buildDayWindows,
  endOfHourIso,
  pickNowMs,
  rainWindow,
  windPhrase,
  windSpeed,
} from "@/lib/forecast-day";
import { formatHourAmPm, formatMeters, formatPercent, formatTempC, rainPercent } from "@/lib/format";
import { GLOSSARY, SEMAFORO_LABEL, pathogenTerm } from "@/lib/glossary";
import { getCrop } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import { peruHour } from "@/lib/time";

function PdfIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
      <path d="M9 13h6M9 17h4" />
    </svg>
  );
}

function DropIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
      <path d="M12 3c0 0-7 8.2-7 12.2A7 7 0 0 0 12 22a7 7 0 0 0 7-6.8C19 11.2 12 3 12 3Z" />
    </svg>
  );
}

function MapIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M9 4 3 6.5v13L9 17l6 2.5L21 17V4l-6 2.5L9 4Z" />
      <path d="M9 4v13M15 6.5v13" />
    </svg>
  );
}

const ACTION_PDF =
  "inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#00540C] px-2 text-sm font-extrabold text-white transition-[filter] hover:brightness-[0.92]";
const ACTION_MAP =
  "inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#78C000] px-2 text-sm font-extrabold text-[#14301B] transition-[filter] hover:brightness-[0.92]";

export function HomeBoard() {
  const { bundle, districtId, cropId, setFarm, nickname, welcomeLine, clearWelcomeLine } = useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);
  const semaforo = bundle.semaforos.find((row) => row.district_id === district.id && row.crop_id === crop.id);
  const hours = bundle.forecasts.filter((row) => row.district_id === district.id);
  const start = bundle.run.created_at;
  const [nowMs, setNowMs] = useState(() => pickNowMs(hours, start, Date.parse(start)));
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [linked, setLinked] = useState(false);

  useEffect(() => {
    const tick = () => setNowMs(pickNowMs(hours, start, Date.now()));
    tick();
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, [hours, start]);

  useEffect(() => {
    fetch("/api/account")
      .then((r) => r.json())
      .then((json: { linked?: boolean }) => setLinked(Boolean(json.linked)))
      .catch(() => setLinked(false));
  }, [alertsOpen]);

  useEffect(() => {
    if (!welcomeLine) return;
    const id = window.setTimeout(() => clearWelcomeLine(), 8000);
    return () => window.clearTimeout(id);
  }, [welcomeLine, clearWelcomeLine]);

  const windows = useMemo(() => buildDayWindows(hours, nowMs), [hours, nowMs]);
  const todayHours = windows[0]?.hours ?? [];

  const days = useMemo(
    () =>
      windows.map((w) => {
        let tMin = w.hours[0]?.t_c ?? 0;
        let tMax = tMin;
        for (const hour of w.hours) {
          tMin = Math.min(tMin, hour.t_c);
          tMax = Math.max(tMax, hour.t_c);
        }
        return { name: w.name, stamp: w.hours[0]?.valid_utc ?? start, tMin, tMax };
      }),
    [windows, start],
  );

  const dayCard = useMemo(() => {
    const peNow = peruHour(new Date(nowMs).toISOString());
    const useTomorrow = peNow >= 18;
    const source = useTomorrow ? windows[1]?.hours ?? [] : windows[0]?.hours ?? [];
    const daylight = source.filter((h) => {
      const hr = peruHour(h.valid_utc);
      return hr >= 6 && hr < 18;
    });
    if (!daylight.length) return null;
    let warmest = daylight[0]!;
    for (const h of daylight) {
      if (h.t_c > warmest.t_c) warmest = h;
    }
    const band = rainWindow(daylight);
    const windAvg = daylight.reduce((s, h) => s + windSpeed(h), 0) / daylight.length;
    let rainText = "Sin lluvia probable en este tramo.";
    if (band) {
      const startIso = daylight[band.start]!.valid_utc;
      const endIso = daylight[band.end]!.valid_utc;
      const startH = formatHourAmPm(startIso);
      const endH = formatHourAmPm(endOfHourIso(endIso));
      const pct = rainPercent(daylight[band.peak]!.precip_prob);
      const sameHour = band.start === band.end;
      rainText = sameHour
        ? `Lluvia más probable a las ${startH} (${formatPercent(pct)}).`
        : `Lluvia más probable entre ${startH} y ${endH} (${formatPercent(pct)}).`;
    } else {
      let peak = daylight[0]!;
      for (const h of daylight) {
        if (rainPercent(h.precip_prob) > rainPercent(peak.precip_prob)) peak = h;
      }
      const pct = rainPercent(peak.precip_prob);
      if (pct >= 20) rainText = `La mayor chance es ${formatPercent(pct)} a las ${formatHourAmPm(peak.valid_utc)}.`;
    }
    return {
      title: useTomorrow ? "Mañana de día" : "Hoy de día",
      subtitle: useTomorrow
        ? "Máxima, lluvia y viento mañana de 6 a. m. a 6 p. m."
        : "Máxima, lluvia y viento de 6 a. m. a 6 p. m.",
      max: warmest.t_c,
      maxHour: warmest.valid_utc,
      rainText,
      windText: windPhrase(windAvg),
    };
  }, [windows, nowMs]);

  const details = semaforo?.details ?? null;
  const short = CROP_THRESHOLDS[crop.id].shortName;
  const main = details
    ? mainRiskCard(district.name, details, todayHours, short)
    : { kind: "tranquilo" as const, level: "verde" as const, phrase: "" };
  const rainInfo = rainInfoToday(todayHours);
  const top = main.level;

  useEffect(() => {
    if (!details) return;
    document.title = `${SEMAFORO_LABEL[top]} · ${district.name} · ${crop.name} · AgroKallpa`;
  }, [details, top, district.name, crop.name]);

  if (!semaforo || !details) {
    return (
      <main id="contenido" className="mx-auto w-full max-w-5xl px-4 py-8">
        <div className="card p-5">
          <h1 className="text-xl font-extrabold">Sin aviso para esta chacra</h1>
          <p className="mt-2 text-sm text-ink-soft">Cambia el distrito o el cultivo, o vuelve a cargar en unos minutos.</p>
        </div>
      </main>
    );
  }

  const frostMarkTemp = details.s1.t_min_2m;
  const phrase = main.phrase;
  const frostPhrase = `Helada: ${SEMAFORO_LABEL[details.s1.level]} · ${formatTempC(details.s1.t_min_2m)} a las ${formatHourAmPm(details.s1.t_min_hour_pe)}`;
  const fungusPhrase = `${details.s2.pathogen}: ${SEMAFORO_LABEL[details.s2.level]} · ${details.s2.streak_hours === 1 ? "1 hora" : `${details.s2.streak_hours} horas`} de humedad`;

  const HeroIcon = main.kind === "hongo" ? IconLeaf : IconFrost;

  return (
    <main id="contenido" className="mx-auto w-full max-w-5xl px-4 py-5 sm:py-8">
      {welcomeLine ? (
        <p className="mb-3 rounded-xl border border-brand-lime-500/40 bg-brand-lime-soft px-4 py-3 text-sm font-extrabold text-brand-green-900" role="status">
          {welcomeLine}
        </p>
      ) : null}
      <section className={`card relative overflow-hidden p-5 sm:p-7 hero-${top}`}>
        <CordilleraBg className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full opacity-80" />
        <div className="relative flex flex-wrap items-start justify-between gap-3 sm:gap-4">
          <div className="min-w-0 max-w-2xl flex-1">
            {nickname ? (
              <p className="mb-2 text-sm font-extrabold text-brand-green-900">Hola, {nickname}</p>
            ) : null}
            <p className={`level-chip level-${top}`}>
              <LevelIcon level={top} className="h-5 w-5" />
              {SEMAFORO_LABEL[top]}
            </p>
            <div className="mt-3 flex items-start gap-2 sm:block">
              <h1 className="min-w-0 flex-1 text-2xl font-extrabold tracking-tight sm:text-3xl">{phrase}</h1>
              <div className="shrink-0 rounded-xl bg-card/80 p-1.5 sm:hidden">
                <HeroIcon className="h-7 w-7 text-brand-blue-700" />
              </div>
            </div>
            {rainInfo.show ? (
              <p className="mt-3 flex items-start gap-2 text-sm font-semibold text-ink">
                <DropIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand-blue-700" />
                <span className="min-w-0">
                  {rainInfo.text} <HelpTip term="lluvia" />
                </span>
              </p>
            ) : null}
            <p className="mt-2 text-sm font-semibold text-ink-soft">
              {district.name} · {crop.name} · {formatMeters(district.elevationM)}
            </p>
          </div>
          <div className="hidden rounded-2xl bg-card/80 p-3 shadow-[var(--shadow-card)] sm:block">
            <HeroIcon className="h-14 w-14 text-brand-blue-700" />
          </div>
        </div>
      </section>

      {dayCard ? (
        <section className="card mt-4 p-4 sm:p-5">
          <h2 className="text-lg font-extrabold">{dayCard.title}</h2>
          <p className="mt-1 text-sm text-ink-soft">{dayCard.subtitle}</p>
          <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-ink-soft">Máxima</dt>
              <dd className="text-2xl font-extrabold">{formatTempC(dayCard.max)}</dd>
              <dd className="text-sm font-semibold text-ink-soft">a las {formatHourAmPm(dayCard.maxHour)}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-ink-soft">
                Lluvia <HelpTip term="lluvia" />
              </dt>
              <dd className="mt-1 text-sm font-semibold leading-snug">{dayCard.rainText}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-ink-soft">Viento</dt>
              <dd className="mt-1 text-base font-extrabold normal-case">{dayCard.windText}</dd>
            </div>
          </dl>
        </section>
      ) : null}

      <section className="mt-4 grid gap-4 md:grid-cols-2">
        <article className="card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-extrabold">
                <IconFrost className="h-5 w-5" />
                Helada
                <HelpTip term="helada" />
              </h2>
              <p className="mt-1 text-sm text-ink-soft">Esta noche y mañana en la madrugada</p>
            </div>
            <div className="flex items-center gap-2">
              <p className={`level-chip level-${details.s1.level}`}>
                <LevelIcon level={details.s1.level} className="h-4 w-4" />
                {SEMAFORO_LABEL[details.s1.level]}
              </p>
              <ShareButton
                variant="icon"
                level={details.s1.level}
                districtId={district.id}
                districtName={district.name}
                cropId={crop.id}
                cropName={crop.name}
                phrase={frostPhrase}
              />
            </div>
          </div>
          <dl className="mt-4 space-y-2">
            <div title={GLOSSARY["lo-mas-frio"]}>
              <dt className="text-xs font-bold uppercase tracking-wide text-ink-soft">Lo más frío del aire</dt>
              <dd className="text-2xl font-extrabold">{formatTempC(details.s1.t_min_2m)}</dd>
            </div>
            {details.s1.t_canopy !== null ? (
              <div title={GLOSSARY["en-las-hojas"]}>
                <dt className="text-xs font-bold uppercase tracking-wide text-ink-soft">En las hojas</dt>
                <dd className="text-lg font-extrabold">{formatTempC(details.s1.t_canopy)}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-ink-soft">Hora</dt>
              <dd className="text-base font-extrabold">{formatHourAmPm(details.s1.t_min_hour_pe)}</dd>
            </div>
          </dl>
          <div className="mt-4">
            <FrostThermometer leafTempC={frostMarkTemp} cropId={crop.id} level={details.s1.level} />
          </div>
          {details.s1.clear_sky ? <p className="mt-2 text-sm font-bold">Cielo despejado: más chance de helada radiativa.</p> : null}
        </article>

        <article className="card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-extrabold">
                <IconLeaf className="h-5 w-5" />
                {details.s2.pathogen}
                <HelpTip term={pathogenTerm(details.s2.pathogen)} />
              </h2>
              <p className="mt-1 text-sm text-ink-soft" title={GLOSSARY["humedad-alta"]}>
                En los próximos 3 días
              </p>
            </div>
            <div className="flex items-center gap-2">
              <p className={`level-chip level-${details.s2.level}`}>
                <LevelIcon level={details.s2.level} className="h-4 w-4" />
                {SEMAFORO_LABEL[details.s2.level]}
              </p>
              <ShareButton
                variant="icon"
                level={details.s2.level}
                districtId={district.id}
                districtName={district.name}
                cropId={crop.id}
                cropName={crop.name}
                phrase={fungusPhrase}
              />
            </div>
          </div>
          <div className="mt-4">
            <FungusBar
              streakHours={details.s2.streak_hours}
              cropId={crop.id}
              level={details.s2.level}
              pathogen={details.s2.pathogen}
            />
          </div>
          <p className="mt-3 text-sm leading-relaxed text-ink-soft">{pathogenAdvice(details)}</p>
        </article>
      </section>

      <section className="mt-4">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-lg font-extrabold">Próximos días</h2>
          <Link href={`/pronostico?d=${districtId}&c=${cropId}`} className="text-sm font-extrabold text-brand-green-900">
            Ver horas
          </Link>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {days.map((day) => (
            <Link key={`${day.name}-${day.stamp}`} href={`/pronostico?d=${districtId}&c=${cropId}`} className="card block p-4 transition-colors duration-150 hover:bg-brand-lime-soft">
              <p className="text-sm font-extrabold">{day.name}</p>
              <p className="mt-2 text-xl font-extrabold">
                {formatTempC(day.tMin)} <span className="text-ink-soft">/</span> {formatTempC(day.tMax)}
              </p>
              <p className="mt-1 text-xs font-semibold text-ink-soft">mín / máx</p>
            </Link>
          ))}
        </div>
      </section>

      <div className="mt-6 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <button
          type="button"
          className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#FC8400] px-2 text-sm font-extrabold text-white transition-[filter] hover:brightness-[0.92]"
          onClick={() => setAlertsOpen(true)}
        >
          {linked ? "🟢 Avisos · Editar" : "Recibir avisos"}
        </button>
        <ShareButton
          variant="row"
          className="w-full"
          level={top}
          districtId={district.id}
          districtName={district.name}
          cropId={crop.id}
          cropName={crop.name}
          phrase={phrase}
        />
        <a className={ACTION_PDF} href={`/api/report?d=${district.id}&c=${crop.id}`} aria-label="Descargar PDF">
          <PdfIcon className="h-5 w-5 shrink-0" />
          <span>PDF</span>
        </a>
        <Link href={`/mapa?d=${districtId}&c=${cropId}`} className={ACTION_MAP}>
          <MapIcon className="h-5 w-5 shrink-0" />
          <span>Ver mapa</span>
        </Link>
      </div>

      {alertsOpen ? (
        <AlertsModal
          key="alerts-open"
          open
          onClose={() => setAlertsOpen(false)}
          districtId={district.id}
          districtName={district.name}
          cropId={crop.id}
          cropName={crop.name}
          details={details}
          hours={hours.slice(0, 24)}
          onFarmChange={setFarm}
        />
      ) : null}
    </main>
  );
}
