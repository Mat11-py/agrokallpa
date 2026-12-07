"use client";

import { useMemo, useState } from "react";
import { useFarm } from "@/components/farm-provider";
import { frostAdvice, pathogenAdvice } from "@/lib/farm-copy";
import { getCrop } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import { colorFor, scaleRange } from "@/lib/map-colors";
import { dayKeyPe, dayLabelPe, formatHourAmPm, formatInt, formatTempC } from "@/lib/format";
import { hourFlags } from "@/lib/shading";
import { isNightPe } from "@/lib/time";
import type { ForecastHour, Level } from "@/lib/types";

function windWord(ms: number) {
  if (ms < 1.5) return "calma";
  if (ms < 4) return "suave";
  if (ms < 7) return "moderado";
  return "fuerte";
}

function skyIcon(precip: number | null) {
  if ((precip ?? 0) >= 50) return "Lluvia";
  if ((precip ?? 0) >= 20) return "Nubes";
  return "Sol";
}

function levelDot(on: boolean, kind: "frost" | "path"): string {
  if (!on) return "bg-semaforo-verde";
  return kind === "frost" ? "bg-semaforo-rojo" : "bg-brand-blue-700";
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
      const rain = Math.max(...list.map((h) => h.precip_prob ?? 0));
      const frost = list.some((h) => hourFlags(h, crop.id, bundle.run.created_at).frost);
      const pathogen = list.some((h) => hourFlags(h, crop.id, bundle.run.created_at).pathogen);
      return { key, list, tMin, tMax, rain, frost, pathogen, label: dayLabelPe(list[0].valid_utc, bundle.run.created_at) };
    });
  }, [rows, crop.id, bundle.run.created_at]);

  const active = days[Math.min(dayIdx, Math.max(days.length - 1, 0))];
  const dayHours = active?.list.slice(0, 24) ?? [];

  const longestRh = useMemo(() => {
    let best = 0;
    let cur = 0;
    for (const h of dayHours) {
      if (h.rh >= 90) {
        cur += 1;
        best = Math.max(best, cur);
      } else cur = 0;
    }
    return best;
  }, [dayHours]);

  const windSlots = useMemo(() => {
    const buckets: { label: string; hours: number[] }[] = [
      { label: "Madrugada", hours: [0, 1, 2, 3, 4, 5] },
      { label: "Mañana", hours: [6, 7, 8, 9, 10, 11] },
      { label: "Tarde", hours: [12, 13, 14, 15, 16, 17] },
      { label: "Noche", hours: [18, 19, 20, 21, 22, 23] },
    ];
    return buckets.map((b) => {
      const items = dayHours.filter((h) => {
        const pe = new Date(h.valid_utc);
        const hour = Number(
          new Intl.DateTimeFormat("en-GB", { timeZone: "America/Lima", hour: "2-digit", hour12: false }).format(pe),
        );
        return b.hours.includes(hour);
      });
      if (!items.length) return { label: b.label, speed: 0, word: "calma" };
      const avg = items.reduce((s, h) => s + Math.hypot(h.u, h.v), 0) / items.length;
      return { label: b.label, speed: avg, word: windWord(avg) };
    });
  }, [dayHours]);

  const frostThreshold = crop.id === "palta" ? 7 : -1;
  const tRange = scaleRange("t_c");
  const nowIso = bundle.run.created_at;

  return (
    <main id="contenido" className="mx-auto w-full max-w-5xl px-4 py-5 sm:py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Pronóstico</h1>
      <p className="mt-1 max-w-[65ch] text-sm text-ink-soft">
        El clima de {district.name} · {crop.name}, como en la app del celular.
      </p>

      <section className="mt-5 grid gap-3 sm:grid-cols-3">
        {days.map((day, i) => (
          <button
            key={day.key}
            type="button"
            aria-pressed={i === dayIdx}
            className={`card p-4 text-left transition-colors duration-150 ${i === dayIdx ? "border-brand-green-900 bg-brand-lime-soft" : "hover:bg-brand-lime-soft/60"}`}
            onClick={() => setDayIdx(i)}
          >
            <p className="text-sm font-extrabold">{day.label}</p>
            <p className="mt-1 text-xs font-bold text-ink-soft">{skyIcon(day.rain)}</p>
            <p className="mt-2 text-xl font-extrabold">
              {formatTempC(day.tMin)} <span className="text-ink-soft">/</span> {formatTempC(day.tMax)}
            </p>
            <p className="mt-1 text-xs font-semibold text-ink-soft">Lluvia {formatInt(day.rain)} %</p>
            <div className="mt-2 flex gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${levelDot(day.frost, "frost")}`} title="Helada" />
              <span className={`h-2.5 w-2.5 rounded-full ${levelDot(day.pathogen, "path")}`} title={crop.pathogen} />
            </div>
          </button>
        ))}
      </section>

      {active ? (
        <>
          <section className="mt-5">
            <h2 className="text-sm font-extrabold">Riesgo por hora</h2>
            <p className="mt-1 text-xs text-ink-soft">Helada · {crop.pathogen}</p>
            <div className="mt-2 space-y-2">
              {(["frost", "pathogen"] as const).map((kind) => (
                <div key={kind} className="flex gap-0.5">
                  {dayHours.map((h) => {
                    const flags = hourFlags(h, crop.id, nowIso);
                    const on = kind === "frost" ? flags.frost : flags.pathogen;
                    const level: Level = on ? "rojo" : "verde";
                    const bg =
                      level === "verde" ? "bg-semaforo-verde/80" : kind === "frost" ? "bg-semaforo-rojo" : "bg-brand-blue-700";
                    return (
                      <span
                        key={`${kind}-${h.valid_utc}`}
                        title={`${formatHourAmPm(h.valid_utc)}`}
                        className={`h-4 min-w-0 flex-1 rounded-sm ${bg}`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </section>

          <section className="mt-5">
            <h2 className="text-sm font-extrabold">Horas</h2>
            <div className="mt-2 flex gap-2 overflow-x-auto pb-2">
              {dayHours.map((h) => {
                const speed = Math.hypot(h.u, h.v);
                const isNow =
                  Math.abs(new Date(h.valid_utc).getTime() - new Date(nowIso).getTime()) < 45 * 60_000;
                return (
                  <div
                    key={h.valid_utc}
                    className={`card min-w-[4.6rem] shrink-0 p-2 text-center ${isNow ? "border-brand-green-900 bg-brand-lime-soft" : ""}`}
                  >
                    <p className="text-[10px] font-bold text-ink-soft">{formatHourAmPm(h.valid_utc)}</p>
                    <p className="mt-1 text-sm font-extrabold">{formatTempC(h.t_c)}</p>
                    <p className="mt-1 text-[10px] font-semibold text-brand-blue-700">{formatInt(h.precip_prob ?? 0)}%</p>
                    <p className="mt-1 text-[10px] font-semibold text-ink-soft" style={{ transform: `rotate(${(((Math.atan2(-h.u, -h.v) * 180) / Math.PI) + 360) % 360}deg)` }}>
                      ↑
                    </p>
                    <p className="text-[9px] text-ink-soft">{windWord(speed)}</p>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="mt-5 card p-4">
            <h2 className="text-sm font-extrabold">Temperatura</h2>
            <p className="mt-1 text-xs text-ink-soft">
              Tus {crop.name.toLowerCase()} se dañan bajo {frostThreshold} °C
              {crop.id !== "palta" ? " en las hojas" : ""}.
            </p>
            <div className="relative mt-3 h-40 sm:h-44">
              <svg viewBox={`0 0 ${Math.max(dayHours.length - 1, 1) * 10} 100`} className="h-full w-full" preserveAspectRatio="none">
                {dayHours.map((h, i) => {
                  if (!isNightPe(h.valid_utc)) return null;
                  return <rect key={`n-${h.valid_utc}`} x={i * 10 - 5} y={0} width={10} height={100} fill="#ECE6D8" opacity={0.45} />;
                })}
                <polyline
                  fill="none"
                  stroke="#FC8400"
                  strokeWidth="1.2"
                  strokeDasharray="3 2"
                  points={dayHours.map((_, i) => `${i * 10},${100 - ((frostThreshold - tRange.min) / (tRange.max - tRange.min)) * 100}`).join(" ")}
                />
                {dayHours.map((h, i) => {
                  if (i === 0) return null;
                  const prev = dayHours[i - 1];
                  const y0 = 100 - ((prev.t_c - tRange.min) / (tRange.max - tRange.min)) * 100;
                  const y1 = 100 - ((h.t_c - tRange.min) / (tRange.max - tRange.min)) * 100;
                  const [r, g, b] = colorFor("t_c", h.t_c, tRange.min, tRange.max);
                  return (
                    <line
                      key={`t-${h.valid_utc}`}
                      x1={(i - 1) * 10}
                      y1={y0}
                      x2={i * 10}
                      y2={y1}
                      stroke={`rgb(${r},${g},${b})`}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  );
                })}
              </svg>
            </div>
          </section>

          <section className="mt-4 card p-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold">Humedad</h2>
                <p className="mt-1 text-xs text-ink-soft">Humedad que favorece al hongo: 90 %</p>
              </div>
              <p className="text-xs font-extrabold text-brand-green-900">
                La racha más larga: {longestRh} horas seguidas
              </p>
            </div>
            <div className="mt-3 flex h-36 items-end gap-0.5 sm:h-40">
              {dayHours.map((h) => {
                const tall = Math.max(4, (h.rh / 100) * 100);
                const hot = h.rh >= 90;
                return (
                  <div key={`rh-${h.valid_utc}`} className="flex min-w-0 flex-1 flex-col items-center justify-end" title={`${formatHourAmPm(h.valid_utc)} · ${formatInt(h.rh)} %`}>
                    <span
                      className={`w-full rounded-t-sm ${hot ? "bg-brand-blue-700" : "bg-[#8ec5e8]"}`}
                      style={{ height: `${tall}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="pointer-events-none relative -mt-36 h-36 border-t border-dashed border-brand-blue-700/50 sm:-mt-40 sm:h-40" style={{ top: `${100 - 90}%` }} />
          </section>

          <section className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="card p-4">
              <h2 className="text-sm font-extrabold">Lluvia</h2>
              <div className="mt-3 flex h-28 items-end gap-0.5">
                {dayHours.map((h) => (
                  <span
                    key={`p-${h.valid_utc}`}
                    className="min-w-0 flex-1 rounded-t-sm bg-brand-blue-700/70"
                    style={{ height: `${Math.max(3, (h.precip_prob ?? 0))}%` }}
                    title={`${formatHourAmPm(h.valid_utc)} · ${formatInt(h.precip_prob ?? 0)} %`}
                  />
                ))}
              </div>
            </div>
            <div className="card p-4">
              <h2 className="text-sm font-extrabold">Viento</h2>
              <ul className="mt-3 space-y-2">
                {windSlots.map((slot) => (
                  <li key={slot.label} className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-ink-soft">{slot.label}</span>
                    <span className="font-extrabold capitalize">{slot.word}</span>
                  </li>
                ))}
              </ul>
            </div>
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
