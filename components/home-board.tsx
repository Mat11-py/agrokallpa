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
import { heroPhrase, pathogenAdvice, topLevel } from "@/lib/farm-copy";
import { buildDayWindows, pickNowMs } from "@/lib/forecast-day";
import { formatHourAmPm, formatTempC } from "@/lib/format";
import { GLOSSARY, SEMAFORO_LABEL, pathogenTerm } from "@/lib/glossary";
import { getCrop } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";

export function HomeBoard() {
  const { bundle, districtId, cropId, setFarm } = useFarm();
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

  const days = useMemo(
    () =>
      buildDayWindows(hours, nowMs).map((w) => {
        let tMin = w.hours[0]?.t_c ?? 0;
        let tMax = tMin;
        for (const hour of w.hours) {
          tMin = Math.min(tMin, hour.t_c);
          tMax = Math.max(tMax, hour.t_c);
        }
        return { name: w.name, stamp: w.hours[0]?.valid_utc ?? start, tMin, tMax };
      }),
    [hours, nowMs, start],
  );

  if (!semaforo) {
    return (
      <main id="contenido" className="mx-auto w-full max-w-5xl px-4 py-8">
        <div className="card p-5">
          <h1 className="text-xl font-extrabold">Sin aviso para esta chacra</h1>
          <p className="mt-2 text-sm text-ink-soft">Cambia el distrito o el cultivo, o vuelve a cargar en unos minutos.</p>
        </div>
      </main>
    );
  }

  const details = semaforo.details;
  const top = topLevel(details);
  const frostMarkTemp = details.s1.t_min_2m;
  const phrase = heroPhrase(district.name, details);
  const frostPhrase = `Helada: ${SEMAFORO_LABEL[details.s1.level]} · ${formatTempC(details.s1.t_min_2m)} a las ${formatHourAmPm(details.s1.t_min_hour_pe)}`;
  const fungusPhrase = `${details.s2.pathogen}: ${SEMAFORO_LABEL[details.s2.level]} · ${details.s2.streak_hours} h de humedad`;

  return (
    <main id="contenido" className="mx-auto w-full max-w-5xl px-4 py-5 sm:py-8">
      <section className={`card relative overflow-hidden p-5 sm:p-7 hero-${top}`}>
        <CordilleraBg className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full opacity-80" />
        <div className="relative flex flex-wrap items-start justify-between gap-3 sm:gap-4">
          <div className="min-w-0 max-w-2xl flex-1">
            <p className={`level-chip level-${top}`}>
              <LevelIcon level={top} className="h-5 w-5" />
              {SEMAFORO_LABEL[top]}
            </p>
            <div className="mt-3 flex items-start gap-2 sm:block">
              <h1 className="min-w-0 flex-1 text-2xl font-extrabold tracking-tight sm:text-3xl">{phrase}</h1>
              <div className="shrink-0 rounded-xl bg-card/80 p-1.5 sm:hidden">
                {top === details.s2.level && RANK(details.s2.level) > RANK(details.s1.level) ? (
                  <IconLeaf className="h-7 w-7 text-semaforo-rojo" />
                ) : (
                  <IconFrost className="h-7 w-7 text-brand-blue-700" />
                )}
              </div>
            </div>
            <p className="mt-2 text-sm font-semibold text-ink-soft">
              {district.name} · {crop.name} · {district.elevationM} m
            </p>
          </div>
          <div className="hidden rounded-2xl bg-card/80 p-3 shadow-[var(--shadow-card)] sm:block">
            {top === details.s2.level && RANK(details.s2.level) > RANK(details.s1.level) ? (
              <IconLeaf className="h-14 w-14 text-semaforo-rojo" />
            ) : (
              <IconFrost className="h-14 w-14 text-brand-blue-700" />
            )}
          </div>
        </div>
      </section>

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

      <div className="mt-6 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-stretch">
        <button
          type="button"
          className="telegram-cta col-span-2 !min-h-14 sm:col-span-1 sm:flex-1"
          onClick={() => setAlertsOpen(true)}
        >
          {linked ? "🟢 Avisos activos · Editar" : "Recibir avisos en Telegram"}
        </button>
        <ShareButton
          variant="row"
          className="sm:w-auto"
          level={top}
          districtId={district.id}
          districtName={district.name}
          cropId={crop.id}
          cropName={crop.name}
          phrase={phrase}
        />
        <button
          type="button"
          className="hidden"
          aria-hidden
          tabIndex={-1}
          title="PDF en Fase C"
        >
          PDF
        </button>
        <Link
          href={`/mapa?d=${districtId}&c=${cropId}`}
          className="col-span-3 inline-flex min-h-11 items-center justify-center rounded-xl border border-card-border px-4 text-sm font-extrabold text-brand-green-900 sm:col-span-1"
        >
          Ver el mapa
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

function RANK(level: "verde" | "amarillo" | "rojo") {
  return level === "rojo" ? 2 : level === "amarillo" ? 1 : 0;
}
