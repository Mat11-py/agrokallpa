"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useFarm } from "@/components/farm-provider";
import { ForecastScene, SkyIcon } from "@/components/forecast-scene";
import { FrostThermometer, FungusBar } from "@/components/risk-gauges";
import { ShareButton } from "@/components/share-button";
import { CROP_THRESHOLDS } from "@/lib/crop-thresholds";
import { getCrop } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import {
  buildDayWindows,
  computeHourRisks,
  endOfHourIso,
  isAtento,
  isDarkHour,
  maxLevel,
  pickNowMs,
  rainWindow,
  riskOf,
  skyKind,
  skyPhrase,
  summarizeWindow,
  windLeanDeg,
  windPhrase,
  windSpeed,
  windWord,
  rainWord,
  type DayWindow,
  type HourRisk,
  type WindowSummary,
} from "@/lib/forecast-day";
import { formatHourAmPm, formatInt, formatPercent, formatTempC, hourArticle, rainPercent } from "@/lib/format";
import { SEMAFORO_LABEL } from "@/lib/glossary";
import { peruHour } from "@/lib/time";
import type { ForecastHour, Level } from "@/lib/types";

const DOT_BG: Record<Level, string> = {
  verde: "bg-semaforo-verde",
  amarillo: "bg-semaforo-ambar",
  rojo: "bg-semaforo-rojo",
};

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n));
}

function defaultIndex(win: DayWindow) {
  if (win.id === "hoy") return 0;
  const noon = win.hours.findIndex((h) => peruHour(h.valid_utc) === 12);
  return noon >= 0 ? noon : 0;
}

function nearestIndex(hours: ForecastHour[], ms: number) {
  let best = 0;
  let dist = Infinity;
  hours.forEach((h, i) => {
    const d = Math.abs(Date.parse(h.valid_utc) - ms);
    if (d < dist) {
      dist = d;
      best = i;
    }
  });
  return best;
}

// ---------------------------------------------------------------------------
// Pestañas de día
// ---------------------------------------------------------------------------

function DayTabs({
  windows,
  summaries,
  activeIdx,
  onPick,
}: {
  windows: DayWindow[];
  summaries: WindowSummary[];
  activeIdx: number;
  onPick: (i: number) => void;
}) {
  return (
    <div role="group" aria-label="Día del pronóstico" className="grid grid-cols-3 gap-2 sm:gap-3">
      {windows.map((win, i) => {
        const sum = summaries[i];
        const cloudAvg = win.hours.reduce((s, h) => s + (h.cloud_cover ?? 0), 0) / Math.max(win.hours.length, 1);
        const kind = skyKind({ precip_prob: sum.rainMax, cloud_cover: cloudAvg });
        const active = i === activeIdx;
        return (
          <button
            key={win.id}
            type="button"
            aria-pressed={active}
            onClick={() => onPick(i)}
            className={`card min-w-0 p-2.5 text-left transition-colors duration-150 sm:p-3.5 ${
              active ? "border-brand-green-900 bg-brand-lime-soft" : "hover:bg-brand-lime-soft/60"
            }`}
          >
            <p className="text-xs font-extrabold leading-tight sm:text-sm">
              {win.name}
              {win.untilLabel ? <span className="font-semibold text-ink-soft"> · {win.untilLabel}</span> : null}
            </p>
            <div className="mt-2 flex items-center gap-1.5 sm:gap-2">
              <SkyIcon kind={kind} className="h-6 w-6 shrink-0 text-brand-blue-700 sm:h-7 sm:w-7" />
              <p className="text-sm font-extrabold sm:text-lg">
                {formatInt(sum.tMin)}°<span className="text-ink-soft"> / </span>
                {formatInt(sum.tMax)}°
              </p>
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-ink sm:text-xs">
              <span className={`h-3 w-3 shrink-0 rounded-full ${DOT_BG[sum.risk]}`} aria-hidden="true" />
              {SEMAFORO_LABEL[sum.risk]}
            </p>
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Deslizador de horas
// ---------------------------------------------------------------------------

function HourSlider({
  hours,
  risks,
  idx,
  nowIdx,
  summary,
  onChange,
  onNow,
}: {
  hours: ForecastHour[];
  risks: Map<string, HourRisk>;
  idx: number;
  nowIdx: number;
  summary: WindowSummary;
  onChange: (i: number) => void;
  onNow: () => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const n = hours.length;
  const active = hours[idx];
  const pos = (i: number) => `${((i + 0.5) / n) * 100}%`;
  const hasMarks = hours.some((h) => isAtento(riskOf(risks, h).level));

  function idxFromX(clientX: number) {
    const el = trackRef.current;
    if (!el) return idx;
    const r = el.getBoundingClientRect();
    return clamp(Math.floor(((clientX - r.left) / r.width) * n), 0, n - 1);
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    dragging.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    onChange(idxFromX(e.clientX));
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (dragging.current) onChange(idxFromX(e.clientX));
  }

  function endDrag(e: PointerEvent<HTMLDivElement>) {
    dragging.current = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : 0;
    if (step) onChange(clamp(idx + step, 0, n - 1));
    else if (e.key === "PageDown") onChange(clamp(idx - 3, 0, n - 1));
    else if (e.key === "PageUp") onChange(clamp(idx + 3, 0, n - 1));
    else if (e.key === "Home") onChange(0);
    else if (e.key === "End") onChange(n - 1);
    else return;
    e.preventDefault();
  }

  const [activeShortcut, setActiveShortcut] = useState<string | null>(null);
  const shortcuts: { label: string; target: number; run: () => void }[] = [
    { label: "Ahora", target: nowIdx, run: onNow },
    { label: "Lo más frío", target: summary.coldestIdx, run: () => onChange(summary.coldestIdx) },
    { label: "Lo más caluroso", target: summary.warmestIdx, run: () => onChange(summary.warmestIdx) },
    { label: "Más lluvia", target: summary.rainiestIdx, run: () => onChange(summary.rainiestIdx) },
  ];

  return (
    <section className="card order-2 min-w-0 p-4" aria-label="Hora del día">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-extrabold">Elige la hora</h2>
        <p className="text-xs font-semibold text-ink-soft">Arrastra o usa las flechas</p>
      </div>

      <div
        role="slider"
        tabIndex={0}
        aria-label="Hora del día"
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={n - 1}
        aria-valuenow={idx}
        aria-valuetext={`${formatHourAmPm(active.valid_utc)}, ${formatTempC(active.t_c)}, ${skyPhrase(active)}`}
        className="mt-3 cursor-pointer select-none rounded-xl px-5 pb-2 pt-7"
        style={{ touchAction: "pan-y" }}
        onPointerDown={(e) => {
          setActiveShortcut(null);
          onPointerDown(e);
        }}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={(e) => {
          setActiveShortcut(null);
          onKeyDown(e);
        }}
      >
        <div ref={trackRef} className="relative">
          {nowIdx >= 0 ? (
            <span
              className="absolute -top-5 -translate-x-1/2 text-[10px] font-extrabold uppercase tracking-wide text-brand-green-900"
              style={{ left: pos(nowIdx) }}
            >
              Ahora
            </span>
          ) : null}

          <div className="relative flex h-11 overflow-hidden rounded-xl border border-card-border">
            {hours.map((h, i) => {
              const level = riskOf(risks, h).level;
              return (
                <span
                  key={h.valid_utc}
                  className={`relative min-w-0 flex-1 ${isDarkHour(peruHour(h.valid_utc)) ? "bg-[#C9D8E7]" : "bg-[var(--brand-sky-soft)]"} ${
                    i === idx ? "brightness-95" : ""
                  }`}
                >
                  {isAtento(level) ? (
                    <span className={`absolute inset-x-0 bottom-0 h-2 ${DOT_BG[level]}`} />
                  ) : null}
                </span>
              );
            })}
          </div>

          {nowIdx >= 0 ? (
            <span
              className="pointer-events-none absolute -top-1 bottom-0 w-0 -translate-x-1/2 border-l-2 border-dashed border-brand-green-900/70"
              style={{ left: pos(nowIdx) }}
              aria-hidden="true"
            />
          ) : null}

          <span
            className="pointer-events-none absolute -top-1 bottom-0 w-[3px] -translate-x-1/2 rounded-full bg-brand-green-900"
            style={{ left: pos(idx) }}
            aria-hidden="true"
          >
            <span className="absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-brand-green-900 shadow-md" />
          </span>

          <div className="relative mt-5 h-4 text-[10px] font-bold text-ink-soft">
            {hours.map((h, i) =>
              peruHour(h.valid_utc) % 6 === 0 ? (
                <span key={h.valid_utc} className="absolute top-0 -translate-x-1/2 whitespace-nowrap" style={{ left: pos(i) }}>
                  {formatHourAmPm(h.valid_utc)}
                </span>
              ) : null,
            )}
          </div>
        </div>
      </div>

      {hasMarks ? (
        <ul className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold text-ink-soft">
          <li className="flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-sm bg-semaforo-ambar" aria-hidden="true" /> {SEMAFORO_LABEL.amarillo}
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-sm bg-semaforo-rojo" aria-hidden="true" /> {SEMAFORO_LABEL.rojo}
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-4 rounded-sm bg-[#C9D8E7]" aria-hidden="true" /> Noche
          </li>
        </ul>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        {shortcuts.map((s) => {
          const pressed = activeShortcut === s.label && s.target === idx;
          return (
            <button
              key={s.label}
              type="button"
              onClick={() => {
                setActiveShortcut(s.label);
                s.run();
              }}
              aria-pressed={pressed}
              className={`min-h-10 rounded-full border px-3.5 text-xs font-extrabold transition-colors duration-150 ${
                pressed
                  ? "border-brand-green-900 bg-brand-lime-soft text-brand-green-900"
                  : "border-card-border bg-card hover:bg-brand-lime-soft/60"
              }`}
            >
              {s.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// ¿Qué pasará?
// ---------------------------------------------------------------------------

function PhraseButton({
  icon,
  onClick,
  children,
}: {
  icon: ReactNode;
  onClick?: () => void;
  children: ReactNode;
}) {
  const body = (
    <>
      <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--brand-sky-soft)] text-brand-blue-700">
        {icon}
      </span>
      <span className="min-w-0 text-[15px] font-semibold leading-snug text-ink">{children}</span>
    </>
  );
  const cls = "flex w-full items-start gap-3 rounded-xl p-2 text-left";
  if (!onClick) return <div className={cls}>{body}</div>;
  return (
    <button type="button" onClick={onClick} className={`${cls} transition-colors duration-150 hover:bg-brand-lime-soft/70`}>
      {body}
    </button>
  );
}

function IconCold({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M10 14.5V5a2 2 0 1 1 4 0v9.5a4 4 0 1 1-4 0Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M12 9v8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function IconWind({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function WhatWillHappen({
  hours,
  risks,
  summary,
  cropShort,
  usesCanopy,
  activeHour,
  onJump,
}: {
  hours: ForecastHour[];
  risks: Map<string, HourRisk>;
  summary: WindowSummary;
  cropShort: string;
  usesCanopy: boolean;
  activeHour: ForecastHour;
  onJump: (i: number) => void;
}) {
  const dawn = hours[summary.dawnIdx];
  const dawnRisk = riskOf(risks, dawn);
  const rain = rainWindow(hours);
  const peakWind = hours[summary.windPeakIdx];
  const avgWord = windWord(summary.windAvg);
  const peakWord = windWord(windSpeed(peakWind));

  let rainText: ReactNode;
  let rainJump: number | undefined;
  if (rain) {
    const peak = rainPercent(hours[rain.peak].precip_prob);
    rainJump = rain.peak;
    rainText =
      rain.start === rain.end ? (
        <>
          Lluvia probable a las <b>{formatHourAmPm(hours[rain.start].valid_utc)}</b> (hasta {formatPercent(peak)}).
        </>
      ) : (
        <>
          Lluvia probable entre {hourArticle(hours[rain.start].valid_utc) === "la" ? "la" : "las"}{" "}
          <b>{formatHourAmPm(hours[rain.start].valid_utc)}</b> y {hourArticle(endOfHourIso(hours[rain.end].valid_utc))}{" "}
          <b>{formatHourAmPm(endOfHourIso(hours[rain.end].valid_utc))}</b> (hasta {formatPercent(peak)}).
        </>
      );
  } else if (summary.rainMax >= 20) {
    rainJump = summary.rainiestIdx;
    rainText = (
      <>
        Poca chance de lluvia: {formatPercent(summary.rainMax)} a las{" "}
        <b>{formatHourAmPm(hours[summary.rainiestIdx].valid_utc)}</b>.
      </>
    );
  } else {
    rainText = <>No se espera lluvia en este tramo.</>;
  }

  let windText: ReactNode;
  if (avgWord === "calma" && peakWord === "calma") windText = <>Casi sin viento todo el día.</>;
  else if (avgWord === peakWord) windText = <>Viento {avgWord} todo el día.</>;
  else
    windText = (
      <>
        {avgWord === "calma" ? "Casi sin viento" : `Viento ${avgWord}`} casi todo el día; lo más fuerte ({peakWord}) a las{" "}
        <b>{formatHourAmPm(peakWind.valid_utc)}</b>
      </>
    );

  const activeRain = rainPercent(activeHour.precip_prob);

  return (
    <section className="card order-3 min-w-0 p-4" aria-label="¿Qué pasará?">
      <h2 className="px-2 text-base font-extrabold">¿Qué pasará?</h2>
      <p className="px-2 text-xs font-semibold text-ink-soft">Toca una frase para verla en la escena</p>
      <ul className="mt-2 space-y-1">
        <li>
          <PhraseButton icon={<IconCold className="h-5 w-5" />} onClick={() => onJump(summary.dawnIdx)}>
            {summary.dawnIsNight ? "La madrugada más fría será" : "Lo más frío será"} a las <b>{formatHourAmPm(dawn.valid_utc)}</b>: <b>{formatTempC(dawn.t_c)}</b>
            {usesCanopy && dawnRisk.canopyC != null ? <> ({formatTempC(dawnRisk.canopyC)} en las hojas)</> : null}. Helada para tus {cropShort}:{" "}
            <span className={`level-chip level-${dawnRisk.frost}`} style={{ paddingBlock: "0.1rem", fontSize: "0.8rem" }}>
              {SEMAFORO_LABEL[dawnRisk.frost]}
            </span>
          </PhraseButton>
        </li>
        <li>
          <PhraseButton
            icon={<SkyIcon kind="rain" className="h-5 w-5" />}
            onClick={rainJump === undefined ? undefined : () => onJump(rainJump)}
          >
            {rainText}
          </PhraseButton>
        </li>
        <li>
          <PhraseButton icon={<IconWind className="h-5 w-5" />} onClick={() => onJump(summary.windPeakIdx)}>
            {windText}
          </PhraseButton>
        </li>
      </ul>
      <p className="mt-3 border-t border-card-border px-2 pt-3 text-sm font-semibold text-ink-soft">
        A las {formatHourAmPm(activeHour.valid_utc)}: {windPhrase(windSpeed(activeHour))}, {rainWord(activeRain)}
        {activeRain > 0 ? ` (${activeRain} %)` : ""}.
      </p>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Tira de horas
// ---------------------------------------------------------------------------

function HourStrip({
  hours,
  risks,
  idx,
  onPick,
  resetKey,
}: {
  hours: ForecastHour[];
  risks: Map<string, HourRisk>;
  idx: number;
  onPick: (i: number) => void;
  resetKey: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = boxRef.current;
    const el = box?.children[idx] as HTMLElement | undefined;
    if (!box || !el) return;
    box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.clientWidth) / 2, behavior: "auto" });
  }, [idx, resetKey]);

  return (
    <section className="order-5 min-w-0" aria-label="Hora por hora">
      <h2 className="text-sm font-extrabold">Hora por hora</h2>
      <div ref={boxRef} className="relative mt-2 flex gap-2 overflow-x-auto pb-2">
        {hours.map((h, i) => {
          const rain = rainPercent(h.precip_prob);
          const level = riskOf(risks, h).level;
          const selected = i === idx;
          return (
            <button
              key={h.valid_utc}
              type="button"
              aria-pressed={selected}
              onClick={() => onPick(i)}
              className={`card relative w-[4.6rem] shrink-0 overflow-hidden px-2 pb-3 pt-2 text-center transition-colors duration-150 ${
                selected ? "border-brand-green-900 bg-brand-lime-soft" : "hover:bg-brand-lime-soft/60"
              }`}
            >
              <p className="text-[11px] font-extrabold text-ink-soft">{formatHourAmPm(h.valid_utc)}</p>
              <SkyIcon
                kind={skyKind(h, isDarkHour(peruHour(h.valid_utc)))}
                className="mx-auto mt-1 h-6 w-6 text-brand-blue-700"
              />
              <p className="mt-1 text-base font-extrabold">{formatInt(h.t_c)}°</p>
              <p className="mt-0.5 text-[11px] font-bold text-brand-blue-700" title="Probabilidad de lluvia">
                {rain} %
              </p>
              {isAtento(level) ? (
                <span className={`absolute inset-x-0 bottom-0 h-1.5 ${DOT_BG[level]}`} aria-hidden="true" />
              ) : null}
              {isAtento(level) ? <span className="sr-only">{SEMAFORO_LABEL[level]}</span> : null}
            </button>
          );
        })}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Pantalla
// ---------------------------------------------------------------------------

export function ForecastBoard() {
  const { bundle, districtId, cropId } = useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);
  const runIso = bundle.run.created_at;
  const th = CROP_THRESHOLDS[crop.id];

  const rows = useMemo(
    () => bundle.forecasts.filter((row) => row.district_id === district.id),
    [bundle.forecasts, district.id],
  );

  // "Ahora": hora actual (Lima). Descarta horas pasadas en la ventana “Hoy y esta noche”.
  const [nowMs, setNowMs] = useState(() => pickNowMs(rows, runIso, Date.now()));
  useEffect(() => {
    const tick = () => setNowMs(pickNowMs(rows, runIso, Date.now()));
    tick();
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, [rows, runIso]);

  const risks = useMemo(() => computeHourRisks(rows, crop.id, runIso), [rows, crop.id, runIso]);
  const windows = useMemo(() => buildDayWindows(rows, nowMs), [rows, nowMs]);
  const summaries = useMemo(() => windows.map((w) => summarizeWindow(w.hours, risks)), [windows, risks]);

  const [dayIdx, setDayIdx] = useState(0);
  const [selectedMs, setSelectedMs] = useState<number | null>(null);

  const dayI = clamp(dayIdx, 0, Math.max(windows.length - 1, 0));
  const win = windows[dayI];
  const summary = summaries[dayI];

  if (!win || !summary) {
    return (
      <main id="contenido" className="mx-auto w-full max-w-none px-4 py-5 sm:px-6 sm:py-8">
        <h1 className="text-2xl font-extrabold tracking-tight">Pronóstico</h1>
        <p className="mt-6 text-sm font-semibold">Aún no hay horas para mostrar.</p>
      </main>
    );
  }

  const hours = win.hours;
  const idx = selectedMs === null ? defaultIndex(win) : nearestIndex(hours, selectedMs);
  const active = hours[idx];
  const activeRisk = riskOf(risks, active);
  const nowIdx = win.id === "hoy" ? hours.findIndex((h) => Date.parse(h.valid_utc) === nowMs) : -1;

  const pickHour = (i: number) => setSelectedMs(Date.parse(hours[clamp(i, 0, hours.length - 1)].valid_utc));
  const pickDay = (i: number) => {
    setDayIdx(i);
    setSelectedMs(null);
  };

  const frostLevel = hours.reduce<Level>((lv, h) => maxLevel(lv, riskOf(risks, h).frost), "verde");
  const fungusLevel = hours.reduce<Level>((lv, h) => maxLevel(lv, riskOf(risks, h).fungus), "verde");
  const coldestAir = Math.min(...hours.map((h) => riskOf(risks, h).frostCompareC));

  const sharePhrase = `Pronóstico · ${SEMAFORO_LABEL[maxLevel(frostLevel, fungusLevel)]}: lo más frío ${formatTempC(coldestAir)}`;

  return (
    <main id="contenido" className="mx-auto w-full max-w-none px-4 py-5 sm:px-6 sm:py-8">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Pronóstico</h1>
          <p className="mt-1 max-w-[65ch] text-sm text-ink-soft">
            El clima de {district.name} · {crop.name}, hora por hora.
          </p>
        </div>
        <ShareButton
          variant="chip"
          level={maxLevel(frostLevel, fungusLevel)}
          districtId={district.id}
          districtName={district.name}
          cropId={crop.id}
          cropName={crop.name}
          phrase={sharePhrase}
        />
      </div>

      <div className="mt-5">
        <DayTabs windows={windows} summaries={summaries} activeIdx={dayI} onPick={pickDay} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[3fr_2fr] lg:items-start">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          <div className="order-1 min-w-0">
            <ForecastScene
              cropId={crop.id}
              hour={peruHour(active.valid_utc)}
              rainProb={rainPercent(active.precip_prob)}
              cloudCover={active.cloud_cover}
              windMs={windSpeed(active)}
              windLean={windLeanDeg(active)}
              rh={active.rh}
              frost={activeRisk.frost}
              hourLabel={formatHourAmPm(active.valid_utc)}
              tempLabel={formatTempC(active.t_c)}
              phrase={skyPhrase(active)}
            />
          </div>

          <HourSlider
            hours={hours}
            risks={risks}
            idx={idx}
            nowIdx={nowIdx}
            summary={summary}
            onChange={pickHour}
            onNow={() => pickDay(0)}
          />

          <HourStrip hours={hours} risks={risks} idx={idx} onPick={pickHour} resetKey={`${win.id}-${hours.length}`} />
        </div>

        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          <WhatWillHappen
            hours={hours}
            risks={risks}
            summary={summary}
            cropShort={th.shortName}
            usesCanopy={crop.usesCanopy}
            activeHour={active}
            onJump={pickHour}
          />

          <section className="card order-4 min-w-0 space-y-5 p-4" aria-label="Riesgo para tu cultivo">
            <h2 className="text-base font-extrabold">Riesgo para tu {th.shortName}</h2>
            <FrostThermometer leafTempC={coldestAir} cropId={crop.id} level={frostLevel} />
            <FungusBar streakHours={win.hours.length ? summary.streakHours : 0} cropId={crop.id} level={fungusLevel} pathogen={crop.pathogen} />
          </section>
        </div>
      </div>
    </main>
  );
}
