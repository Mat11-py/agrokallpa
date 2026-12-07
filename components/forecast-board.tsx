"use client";

import { useMemo, useState } from "react";
import { DayHour } from "@/components/day-hour";
import { useFarm } from "@/components/farm-provider";
import { frostAdvice, pathogenAdvice } from "@/lib/farm-copy";
import { getCrop } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import { dayKeyPe, dayLabelPe, formatHourAmPm, formatTempC, rainPercent } from "@/lib/format";
import { hourFlags } from "@/lib/shading";
import { peruHour } from "@/lib/time";
import type { ForecastHour, Level } from "@/lib/types";

function windWord(ms: number) {
  if (ms < 1.5) return "calma";
  if (ms < 4) return "suave";
  if (ms < 7) return "moderado";
  return "fuerte";
}

function SkyGlyph({ precip, className }: { precip: number; className?: string }) {
  if (precip >= 50) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M7 15h11a3.5 3.5 0 0 0 .2-7 5 5 0 0 0-9.6-1.2A4 4 0 0 0 7 15Z" stroke="currentColor" strokeWidth="1.8" />
        <path d="M9 18v2M12 17v3M15 18v2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (precip >= 20) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M7 16h11a3.5 3.5 0 0 0 .2-7 5 5 0 0 0-9.6-1.2A4 4 0 0 0 7 16Z" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    );
  }
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="3.5" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function hourRiskLevel(h: ForecastHour, cropId: ReturnType<typeof getCrop>["id"], nowIso: string): Level {
  const flags = hourFlags(h, cropId, nowIso);
  if (flags.frost) return "rojo";
  if (flags.pathogen) return "amarillo";
  return "verde";
}

function riskBg(level: Level) {
  if (level === "rojo") return "bg-semaforo-rojo";
  if (level === "amarillo") return "bg-semaforo-ambar";
  return "bg-semaforo-verde";
}

export function ForecastBoard() {
  const { bundle, districtId, cropId } = useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);
  const [dayIdx, setDayIdx] = useState(0);
  const semaforo = bundle.semaforos.find((row) => row.district_id === district.id && row.crop_id === crop.id);
  const rows = useMemo(
    () => bundle.forecasts.filter((row) => row.district_id === district.id),
    [bundle.forecasts, district.id],
  );

  const days = useMemo(() => {
    const map = new Map<string, ForecastHour[]>();
    for (const row of rows) {
      const key = dayKeyPe(row.valid_utc);
      const list = map.get(key) ?? [];
      list.push(row);
      map.set(key, list);
    }
    return [...map.entries()].slice(0, 3).map(([key, list]) => {
      const tMin = Math.min(...list.map((h) => h.t_c));
      const tMax = Math.max(...list.map((h) => h.t_c));
      const rain = Math.max(0, ...list.map((h) => rainPercent(h.precip_prob)));
      const frost = list.some((h) => hourFlags(h, crop.id, bundle.run.created_at).frost);
      const pathogen = list.some((h) => hourFlags(h, crop.id, bundle.run.created_at).pathogen);
      return { key, list, tMin, tMax, rain, frost, pathogen, label: dayLabelPe(list[0].valid_utc, bundle.run.created_at) };
    });
  }, [rows, crop.id, bundle.run.created_at]);

  const active = days[Math.min(dayIdx, Math.max(days.length - 1, 0))];
  const dayHours = active?.list.slice(0, 24) ?? [];

  const windSlots = useMemo(() => {
    const buckets: { label: string; hours: number[] }[] = [
      { label: "Madrugada", hours: [0, 1, 2, 3, 4, 5] },
      { label: "Mañana", hours: [6, 7, 8, 9, 10, 11] },
      { label: "Tarde", hours: [12, 13, 14, 15, 16, 17] },
      { label: "Noche", hours: [18, 19, 20, 21, 22, 23] },
    ];
    return buckets.map((b) => {
      const items = dayHours.filter((h) => b.hours.includes(peruHour(h.valid_utc)));
      if (!items.length) return { label: b.label, speed: 0, word: "calma" };
      const avg = items.reduce((s, h) => s + Math.hypot(h.u, h.v), 0) / items.length;
      return { label: b.label, speed: avg, word: windWord(avg) };
    });
  }, [dayHours]);

  const frostThreshold = crop.id === "palta" ? 7 : -1;
  const nowIso = bundle.run.created_at;

  return (
    <main id="contenido" className="mx-auto w-full max-w-5xl px-4 py-5 sm:py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Pronóstico</h1>
      <p className="mt-1 max-w-[65ch] text-sm text-ink-soft">
        El clima de {district.name} · {crop.name}, como en la app del celular.
      </p>

      <section className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
        {days.map((day, i) => (
          <button
            key={day.key}
            type="button"
            aria-pressed={i === dayIdx}
            className={`card p-2.5 text-left transition-colors duration-150 sm:p-4 ${
              i === dayIdx ? "border-brand-green-900 bg-brand-lime-soft" : "hover:bg-brand-lime-soft/60"
            }`}
            onClick={() => setDayIdx(i)}
          >
            <p className="text-[11px] font-extrabold sm:text-sm">{day.label}</p>
            <SkyGlyph precip={day.rain} className="mt-1 h-6 w-6 text-brand-blue-700 sm:h-7 sm:w-7" />
            <p className="mt-1 text-sm font-extrabold sm:mt-2 sm:text-xl">
              {formatTempC(day.tMin)}
              <span className="text-ink-soft"> / </span>
              {formatTempC(day.tMax)}
            </p>
            <p className="mt-0.5 text-[10px] font-semibold text-ink-soft sm:text-xs">Lluvia {day.rain} %</p>
          </button>
        ))}
      </section>

      {active ? (
        <>
          <section className="mt-5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold">Riesgo por hora</h2>
                <p className="mt-1 text-xs text-ink-soft">Helada y {crop.pathogen} en 24 casillas</p>
              </div>
              <ul className="flex flex-wrap gap-3 text-[10px] font-extrabold">
                <li className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-semaforo-verde" /> Verde
                </li>
                <li className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-semaforo-ambar" /> Ámbar
                </li>
                <li className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-semaforo-rojo" /> Rojo
                </li>
              </ul>
            </div>
            <div className="mt-2 flex gap-0.5">
              {dayHours.map((h) => {
                const level = hourRiskLevel(h, crop.id, nowIso);
                return (
                  <span
                    key={`risk-${h.valid_utc}`}
                    title={`${formatHourAmPm(h.valid_utc)}`}
                    className={`h-5 min-w-0 flex-1 rounded-sm ${riskBg(level)}`}
                  />
                );
              })}
            </div>
            <div className="relative mt-1 h-4 text-[10px] font-bold text-ink-soft">
              {dayHours.map((h, i) =>
                i % 6 === 0 ? (
                  <span
                    key={`lbl-${h.valid_utc}`}
                    className="absolute top-0 -translate-x-1/2"
                    style={{ left: `${(i / Math.max(dayHours.length - 1, 1)) * 100}%` }}
                  >
                    {formatHourAmPm(h.valid_utc)}
                  </span>
                ) : null,
              )}
            </div>
          </section>

          <DayHour hours={dayHours} frostThreshold={frostThreshold} nowIso={nowIso} />

          <section className="mt-4 card p-4">
            <h2 className="text-sm font-extrabold">Viento por tramo</h2>
            <ul className="mt-3 space-y-2">
              {windSlots.map((slot) => (
                <li key={slot.label} className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-ink-soft">{slot.label}</span>
                  <span className="font-extrabold capitalize">{slot.word}</span>
                </li>
              ))}
            </ul>
          </section>

          {semaforo ? (
            <section className="mt-4 card p-4">
              <h2 className="text-sm font-extrabold">Qué significa para tu cultivo</h2>
              <ul className="mt-2 space-y-2 text-sm leading-relaxed text-ink-soft">
                <li>{frostAdvice(semaforo.details)}</li>
                <li>{pathogenAdvice(semaforo.details)}</li>
                {semaforo.details.s1.clear_sky ? <li>Cielo despejado: más chance de helada radiativa.</li> : null}
              </ul>
            </section>
          ) : null}
        </>
      ) : (
        <p className="mt-6 text-sm font-semibold">Aún no hay horas para mostrar.</p>
      )}
    </main>
  );
}
