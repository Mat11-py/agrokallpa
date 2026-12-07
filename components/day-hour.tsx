"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { colorFor, scaleRange } from "@/lib/map-colors";
import { formatHourAmPm, formatInt, formatTempC, rainPercent } from "@/lib/format";
import { isNightPe, peruHour } from "@/lib/time";
import type { ForecastHour } from "@/lib/types";

function windWord(ms: number) {
  if (ms < 1.5) return "calma";
  if (ms < 4) return "suave";
  if (ms < 7) return "moderado";
  return "fuerte";
}

function humidityWord(rh: number) {
  if (rh < 50) return "seco";
  if (rh < 70) return "normal";
  if (rh < 90) return "húmedo";
  return "muy húmedo";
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
      <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

type Props = {
  hours: ForecastHour[];
  frostThreshold: number;
  nowIso: string;
};

export function DayHour({ hours, frostThreshold, nowIso }: Props) {
  const tRange = scaleRange("t_c");
  const [hourIdx, setHourIdx] = useState(0);
  const railRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<SVGSVGElement>(null);

  const dayMaxRain = useMemo(() => Math.max(0, ...hours.map((h) => rainPercent(h.precip_prob))), [hours]);
  const extremes = useMemo(() => {
    if (!hours.length) return null;
    let minI = 0;
    let maxI = 0;
    hours.forEach((h, i) => {
      if (h.t_c < hours[minI].t_c) minI = i;
      if (h.t_c > hours[maxI].t_c) maxI = i;
    });
    return { minI, maxI, min: hours[minI], max: hours[maxI] };
  }, [hours]);

  useEffect(() => {
    if (!hours.length) return;
    const now = new Date(nowIso).getTime();
    let best = 0;
    let dist = Infinity;
    hours.forEach((h, i) => {
      const d = Math.abs(new Date(h.valid_utc).getTime() - now);
      if (d < dist) {
        dist = d;
        best = i;
      }
    });
    setHourIdx(best);
  }, [hours, nowIso]);

  useEffect(() => {
    const el = railRef.current?.children[hourIdx] as HTMLElement | undefined;
    el?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [hourIdx]);

  const active = hours[hourIdx];
  const showFrostLine = extremes ? extremes.min.t_c <= frostThreshold + 5 : false;
  const w = Math.max(hours.length - 1, 1) * 12;
  const hSvg = 100;
  const yOf = (t: number) => hSvg - ((t - tRange.min) / (tRange.max - tRange.min || 1)) * hSvg;
  const nowIdx = hours.findIndex((h) => Math.abs(new Date(h.valid_utc).getTime() - new Date(nowIso).getTime()) < 45 * 60_000);

  function pickFromClientX(clientX: number) {
    const svg = chartRef.current;
    if (!svg || hours.length < 2) return;
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * w;
    const idx = Math.max(0, Math.min(hours.length - 1, Math.round(x / 12)));
    setHourIdx(idx);
  }

  if (!active || !extremes) return null;

  const speed = Math.hypot(active.u, active.v);
  const rain = rainPercent(active.precip_prob);
  const areaPts = hours
    .map((hour, i) => `${i * 12},${yOf(hour.t_c)}`)
    .join(" ");
  const areaPoly = `0,${hSvg} ${areaPts} ${(hours.length - 1) * 12},${hSvg}`;

  return (
    <section className="mt-5">
      <h2 className="text-sm font-extrabold">Tu día hora a hora</h2>

      <article className="card mt-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-ink-soft">{formatHourAmPm(active.valid_utc)}</p>
            <p className="mt-1 text-3xl font-extrabold">{formatTempC(active.t_c)}</p>
            <p className="mt-2 text-sm font-semibold capitalize text-ink-soft">
              Humedad {humidityWord(active.rh)} · {formatInt(active.rh)} %
            </p>
            <p className="mt-1 text-sm font-semibold text-ink-soft">
              Lluvia {rain} %{rain === dayMaxRain && dayMaxRain > 0 ? " · máximo del día" : ""}
            </p>
            <p className="mt-1 text-sm font-semibold capitalize text-ink-soft">Viento {windWord(speed)}</p>
          </div>
          <SkyGlyph precip={rain} className="h-12 w-12 text-brand-blue-700" />
        </div>
      </article>

      <div className="card mt-3 p-3 sm:p-4">
        <svg
          ref={chartRef}
          viewBox={`0 0 ${w} ${hSvg}`}
          className="h-44 w-full touch-pan-y sm:h-48"
          preserveAspectRatio="none"
          role="img"
          aria-label="Curva de temperatura del día"
          onPointerDown={(e) => {
            (e.target as Element).setPointerCapture?.(e.pointerId);
            pickFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1 || e.pointerType === "touch") pickFromClientX(e.clientX);
          }}
        >
          {hours.map((hour, i) =>
            isNightPe(hour.valid_utc) ? (
              <rect key={`n-${hour.valid_utc}`} x={i * 12 - 6} y={0} width={12} height={hSvg} fill="#ECE6D8" opacity={0.4} />
            ) : null,
          )}
          <polygon points={areaPoly} fill="url(#tempFill)" opacity={0.55} />
          <defs>
            <linearGradient id="tempFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FC8400" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#FC8400" stopOpacity="0.05" />
            </linearGradient>
          </defs>
          {hours.map((hour, i) => {
            if (i === 0) return null;
            const prev = hours[i - 1];
            const [r, g, b] = colorFor("t_c", hour.t_c, tRange.min, tRange.max);
            return (
              <line
                key={`seg-${hour.valid_utc}`}
                x1={(i - 1) * 12}
                y1={yOf(prev.t_c)}
                x2={i * 12}
                y2={yOf(hour.t_c)}
                stroke={`rgb(${r},${g},${b})`}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            );
          })}
          {showFrostLine ? (
            <line
              x1={0}
              y1={yOf(frostThreshold)}
              x2={w}
              y2={yOf(frostThreshold)}
              stroke="#0078cc"
              strokeWidth="1.2"
              strokeDasharray="3 2"
            />
          ) : null}
          {nowIdx >= 0 ? (
            <line x1={nowIdx * 12} y1={0} x2={nowIdx * 12} y2={hSvg} stroke="#00540c" strokeWidth="1.4" strokeDasharray="2 2" />
          ) : null}
          <circle cx={hourIdx * 12} cy={yOf(active.t_c)} r="3.2" fill="#00540c" stroke="#fff" strokeWidth="1.5" />
        </svg>
        <div className="mt-2 flex flex-wrap justify-between gap-2 text-[11px] font-extrabold text-ink">
          <span>
            Mínima {formatTempC(extremes.min.t_c)} · {formatHourAmPm(extremes.min.valid_utc)}
          </span>
          <span>
            Máxima {formatTempC(extremes.max.t_c)} · {formatHourAmPm(extremes.max.valid_utc)}
          </span>
        </div>
        <div className="relative mt-1 h-4 text-[10px] font-bold text-ink-soft">
          {hours.map((hour, i) =>
            peruHour(hour.valid_utc) % 3 === 0 ? (
              <span
                key={hour.valid_utc}
                className="absolute top-0 -translate-x-1/2"
                style={{ left: `${(i / Math.max(hours.length - 1, 1)) * 100}%` }}
              >
                {formatHourAmPm(hour.valid_utc)}
              </span>
            ) : null,
          )}
        </div>

        <div className="mt-3">
          <div className="flex h-3 overflow-hidden rounded-full">
            {hours.map((hour) => {
              const t = hour.rh / 100;
              const r = Math.round(210 + (0 - 210) * t);
              const g = Math.round(180 + (120 - 180) * t);
              const b = Math.round(120 + (204 - 120) * t);
              return <span key={`rh-${hour.valid_utc}`} className="min-w-0 flex-1" style={{ background: `rgb(${r},${g},${b})` }} />;
            })}
          </div>
          <div className="relative mt-1 h-5">
            {hours.map((hour, i) =>
              hour.rh >= 90 ? (
                <span
                  key={`fung-${hour.valid_utc}`}
                  className="absolute top-0 -translate-x-1/2 text-[9px] font-extrabold text-brand-blue-700"
                  style={{ left: `${(i / Math.max(hours.length - 1, 1)) * 100}%` }}
                >
                  hongo
                </span>
              ) : null,
            )}
          </div>
          <p className="text-[10px] font-semibold text-ink-soft">Cinta de humedad · horas ≥ 90 % = horas de hongo</p>
        </div>
      </div>

      <div
        ref={railRef}
        className="mt-3 flex gap-2 overflow-x-auto pb-2 snap-x snap-mandatory"
        style={{ scrollPaddingInline: "1rem" }}
      >
        {hours.map((hour, i) => {
          const r = rainPercent(hour.precip_prob);
          return (
            <button
              key={hour.valid_utc}
              type="button"
              onClick={() => setHourIdx(i)}
              className={`card min-w-[4.75rem] shrink-0 snap-center p-2 text-center ${
                i === hourIdx ? "border-brand-green-900 bg-brand-lime-soft" : ""
              }`}
            >
              <p className="text-[10px] font-bold text-ink-soft">{formatHourAmPm(hour.valid_utc)}</p>
              <SkyGlyph precip={r} className="mx-auto mt-1 h-5 w-5 text-brand-blue-700" />
              <p className="mt-1 text-sm font-extrabold">{formatTempC(hour.t_c)}</p>
              <p className="mt-0.5 text-[10px] font-semibold text-brand-blue-700">{r}%</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
