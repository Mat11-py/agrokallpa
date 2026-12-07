"use client";

import Link from "next/link";
import { CordilleraBg } from "@/components/cordillera-bg";
import { useFarm } from "@/components/farm-provider";
import { HelpTip } from "@/components/help-tip";
import { IconFrost, IconLeaf, LevelIcon } from "@/components/icons";
import { FrostThermometer, FungusBar } from "@/components/risk-gauges";
import { frostAdvice, heroPhrase, pathogenAdvice, topLevel } from "@/lib/farm-copy";
import { dayKeyPe, dayLabelPe, formatHourAmPm, formatTempC } from "@/lib/format";
import { SEMAFORO_LABEL, levelHelpTerm, pathogenTerm } from "@/lib/glossary";
import { getCrop } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";

export function HomeBoard() {
  const { bundle, districtId, cropId } = useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);
  const semaforo = bundle.semaforos.find((row) => row.district_id === district.id && row.crop_id === crop.id);
  const hours = bundle.forecasts.filter((row) => row.district_id === district.id);
  const start = bundle.run.created_at;

  const byDay = new Map<string, { tMin: number; tMax: number; stamp: string }>();
  for (const hour of hours) {
    const key = dayKeyPe(hour.valid_utc);
    const prev = byDay.get(key);
    if (!prev) byDay.set(key, { tMin: hour.t_c, tMax: hour.t_c, stamp: hour.valid_utc });
    else {
      prev.tMin = Math.min(prev.tMin, hour.t_c);
      prev.tMax = Math.max(prev.tMax, hour.t_c);
    }
  }
  const days = [...byDay.values()].slice(0, 3);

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
  const leafTemp = details.s1.t_canopy ?? details.s1.t_min_2m - (crop.usesCanopy ? 1.8 : 0);

  return (
    <main id="contenido" className="mx-auto w-full max-w-5xl px-4 py-5 sm:py-8">
      <section className={`card relative overflow-hidden p-5 sm:p-7 hero-${top}`}>
        <CordilleraBg className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full opacity-80" />
        <div className="relative flex flex-wrap items-start justify-between gap-3 sm:gap-4">
          <div className="min-w-0 max-w-2xl flex-1">
            <p className={`level-chip level-${top}`}>
              <LevelIcon level={top} className="h-5 w-5" />
              {SEMAFORO_LABEL[top]}
              <HelpTip
                term={levelHelpTerm(top === details.s2.level && RANK(details.s2.level) > RANK(details.s1.level) ? "hongo" : "helada", top)}
                className="ml-1"
              />
            </p>
            <div className="mt-3 flex items-start gap-2 sm:block">
              <h1 className="min-w-0 flex-1 text-2xl font-extrabold tracking-tight sm:text-3xl">{heroPhrase(district.name, details)}</h1>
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
            <p className={`level-chip level-${details.s1.level}`}>
              <LevelIcon level={details.s1.level} className="h-4 w-4" />
              {SEMAFORO_LABEL[details.s1.level]}
              <HelpTip term={levelHelpTerm("helada", details.s1.level)} className="ml-1" />
            </p>
          </div>
          <dl className="mt-4 space-y-2">
            <div>
              <dt className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-ink-soft">
                Lo más frío del aire <HelpTip term="lo-mas-frio" />
              </dt>
              <dd className="text-2xl font-extrabold">{formatTempC(details.s1.t_min_2m)}</dd>
            </div>
            {details.s1.t_canopy !== null ? (
              <div>
                <dt className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-ink-soft">
                  En las hojas <HelpTip term="en-las-hojas" />
                </dt>
                <dd className="text-lg font-extrabold">{formatTempC(details.s1.t_canopy)}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-ink-soft">Hora</dt>
              <dd className="text-base font-extrabold">{formatHourAmPm(details.s1.t_min_hour_pe)}</dd>
            </div>
          </dl>
          <div className="mt-4">
            <FrostThermometer leafTempC={leafTemp} cropId={crop.id} level={details.s1.level} />
          </div>
          <p className="mt-3 text-sm leading-relaxed text-ink-soft">{frostAdvice(details)}</p>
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
              <p className="mt-1 flex items-center gap-1 text-sm text-ink-soft">
                Humedad alta en los próximos 3 días <HelpTip term="humedad-alta" />
              </p>
            </div>
            <p className={`level-chip level-${details.s2.level}`}>
              <LevelIcon level={details.s2.level} className="h-4 w-4" />
              {SEMAFORO_LABEL[details.s2.level]}
              <HelpTip term={levelHelpTerm("hongo", details.s2.level)} className="ml-1" />
            </p>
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
            <Link key={day.stamp} href={`/pronostico?d=${districtId}&c=${cropId}`} className="card block p-4 transition-colors duration-150 hover:bg-brand-lime-soft">
              <p className="text-sm font-extrabold">{dayLabelPe(day.stamp, start)}</p>
              <p className="mt-2 text-xl font-extrabold">
                {formatTempC(day.tMin)} <span className="text-ink-soft">/</span> {formatTempC(day.tMax)}
              </p>
              <p className="mt-1 text-xs font-semibold text-ink-soft">mín / máx</p>
            </Link>
          ))}
        </div>
      </section>

      <div className="mt-6 flex flex-wrap gap-3">
        <a className="telegram-cta" href={`https://t.me/AgroKallpaBot?start=${district.id}_${crop.id}`} target="_blank" rel="noreferrer">
          Recibir avisos en Telegram
        </a>
        <Link href={`/mapa?d=${districtId}&c=${cropId}`} className="inline-flex min-h-11 items-center rounded-xl border border-card-border px-4 text-sm font-extrabold text-brand-green-900">
          Ver el mapa
        </Link>
      </div>
    </main>
  );
}

function RANK(level: "verde" | "amarillo" | "rojo") {
  return level === "rojo" ? 2 : level === "amarillo" ? 1 : 0;
}
