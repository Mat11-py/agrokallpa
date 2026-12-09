"use client";

import { useId, useState } from "react";
import { CROP_THRESHOLDS } from "@/lib/crop-thresholds";
import { GLOSSARY, SEMAFORO_LABEL } from "@/lib/glossary";
import { formatTempC } from "@/lib/format";
import type { CropId } from "@/lib/crops";
import type { Level } from "@/lib/types";

const T_MIN = -5;
const T_MAX = 20;
const H_MAX = 12;

function clamp01(v: number) {
  return Math.min(1, Math.max(0, v));
}

type Zone = {
  id: string;
  label: string;
  detail: string;
  left: number;
  width: number;
  className: string;
  /** Color de acento de la burbuja (borde / flecha). */
  accent: string;
};

function GaugeZones({
  zones,
  markerPct,
  markerLabel,
  ariaLabel,
}: {
  zones: Zone[];
  markerPct: number;
  markerLabel: string;
  ariaLabel: string;
}) {
  const tipId = useId();
  const [active, setActive] = useState<string | null>(null);
  const current = zones.find((z) => z.id === active) ?? null;
  const tipCenter = current ? current.left + current.width / 2 : 50;

  return (
    <div className="relative pb-1">
      <div
        className="relative h-5 overflow-visible rounded-full bg-[#ece6d8]"
        role="img"
        aria-label={ariaLabel}
        onMouseLeave={() => setActive(null)}
      >
        {zones.map((z) => (
          <button
            key={z.id}
            type="button"
            className={`absolute inset-y-0 cursor-help border-0 p-0 transition-opacity duration-150 ${z.className} ${
              active && active !== z.id ? "opacity-55" : "opacity-100"
            } ${active === z.id ? "ring-2 ring-inset ring-[#14301B]/30" : ""}`}
            style={{ left: `${z.left}%`, width: `${z.width}%` }}
            aria-describedby={active === z.id ? tipId : undefined}
            aria-label={z.label}
            onMouseEnter={() => setActive(z.id)}
            onFocus={() => setActive(z.id)}
            onBlur={() => setActive(null)}
            onClick={() => setActive((v) => (v === z.id ? null : z.id))}
          />
        ))}
        <span
          className="risk-mark pointer-events-none absolute top-1/2 z-10 h-6 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#14301B] shadow"
          style={{ left: `${markerPct}%` }}
          title={markerLabel}
        />
      </div>
      {current ? (
        <div
          id={tipId}
          role="tooltip"
          className="help-tip-bubble absolute top-[calc(100%+0.55rem)] z-20 w-max max-w-[min(260px,calc(100%-0.5rem))] -translate-x-1/2 rounded-xl border bg-[var(--brand-lime-soft)] px-3 py-2 text-sm leading-snug text-[var(--brand-green-900)] shadow-[var(--shadow-card)]"
          style={{ left: `${tipCenter}%`, borderColor: current.accent }}
        >
          <p className="font-extrabold" style={{ color: current.accent === "#F2B600" ? "#7a5a00" : current.accent }}>
            {current.label}
          </p>
          <p className="mt-0.5 text-ink-soft">{current.detail}</p>
          <span
            className="absolute left-1/2 top-0 h-0 w-0 -translate-x-1/2 -translate-y-full border-x-[7px] border-b-[7px] border-x-transparent"
            style={{ borderBottomColor: current.accent }}
            aria-hidden="true"
          />
          <span
            className="absolute left-1/2 top-0 h-0 w-0 -translate-x-1/2 -translate-y-[5px] border-x-[6px] border-b-[6px] border-x-transparent border-b-[var(--brand-lime-soft)]"
            aria-hidden="true"
          />
        </div>
      ) : null}
    </div>
  );
}

export function FrostThermometer({
  leafTempC,
  cropId,
  level,
  valueLabel = "Temperatura del aire esta noche",
}: {
  leafTempC: number;
  cropId: CropId;
  level: Level;
  /** Rótulo del valor marcado (aire a 2 m, no hojas). */
  valueLabel?: string;
}) {
  const th = CROP_THRESHOLDS[cropId];
  const damage = th.frostDamageC;
  const watch = Math.max(damage, th.frostWatchC);
  const pos = clamp01((leafTempC - T_MIN) / (T_MAX - T_MIN)) * 100;
  const damagePct = clamp01((damage - T_MIN) / (T_MAX - T_MIN)) * 100;
  const watchPct = clamp01((watch - T_MIN) / (T_MAX - T_MIN)) * 100;
  const gap = leafTempC - damage;
  const phrase =
    gap > 0.2
      ? `Faltan ${Math.round(gap)} °C para que tus ${th.shortName} se dañen (bajo ${formatTempC(damage)})`
      : `Tus ${th.shortName} están en zona de daño (bajo ${formatTempC(damage)})`;

  const zones: Zone[] = [
    {
      id: "dano",
      label: `Zona de daño · bajo ${formatTempC(damage)}`,
      detail: GLOSSARY["peligro-helada"],
      left: 0,
      width: damagePct,
      className: "bg-semaforo-rojo/85",
      accent: "#D93025",
    },
    {
      id: "atento",
      label: `Zona de atención · hasta ${formatTempC(watch)}`,
      detail: GLOSSARY["atento-helada"],
      left: damagePct,
      width: Math.max(0, watchPct - damagePct),
      className: "bg-semaforo-ambar/85",
      accent: "#F2B600",
    },
    {
      id: "ok",
      label: "Sin riesgo de helada",
      detail: GLOSSARY["sin-riesgo-helada"],
      left: watchPct,
      width: Math.max(0, 100 - watchPct),
      className: "bg-semaforo-verde/75",
      accent: "#1E8E3E",
    },
  ].filter((z) => z.width > 0.4);

  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5 text-sm font-extrabold">
        Termómetro de helada
        <span
          className="ml-auto text-xs font-bold"
          style={{ color: level === "verde" ? "#1E8E3E" : level === "amarillo" ? "#7a5a00" : "#D93025" }}
        >
          {SEMAFORO_LABEL[level]}
        </span>
      </div>
      <p className="mb-2 text-xs font-semibold text-ink-soft">Toca o pasa el mouse sobre cada color para ver qué significa</p>
      <GaugeZones
        zones={zones}
        markerPct={pos}
        markerLabel={`${valueLabel}: ${formatTempC(leafTempC)}`}
        ariaLabel={`Termómetro de helada. ${valueLabel}: ${formatTempC(leafTempC)}`}
      />
      <div className="mt-1 flex justify-between gap-2 text-xs font-semibold text-ink-soft">
        <span>−5 °C</span>
        <span className="text-center font-extrabold text-ink">
          <span className="block text-[0.65rem] font-bold uppercase tracking-wide text-ink-soft">{valueLabel}</span>
          {formatTempC(leafTempC)}
        </span>
        <span>20 °C</span>
      </div>
      <p className="mt-2 text-sm font-semibold leading-snug text-ink">{phrase}</p>
    </div>
  );
}

export function FungusBar({
  streakHours,
  cropId,
  level,
  pathogen,
}: {
  streakHours: number;
  cropId: CropId;
  level: Level;
  pathogen: string;
}) {
  const th = CROP_THRESHOLDS[cropId];
  const need = th.fungusHoursWatch;
  const danger = th.fungusHoursDanger;
  const pos = clamp01(streakHours / H_MAX) * 100;
  const watchPct = clamp01(need / H_MAX) * 100;
  const dangerPct = clamp01(danger / H_MAX) * 100;

  const zones: Zone[] = [
    {
      id: "ok",
      label: `Sin riesgo · menos de ${need} h`,
      detail: GLOSSARY["sin-riesgo-hongo"],
      left: 0,
      width: watchPct,
      className: "bg-semaforo-verde/75",
      accent: "#1E8E3E",
    },
    {
      id: "atento",
      label: `Atento · desde ${need} h húmedas`,
      detail: GLOSSARY["atento-hongo"],
      left: watchPct,
      width: Math.max(0, dangerPct - watchPct),
      className: "bg-semaforo-ambar/85",
      accent: "#F2B600",
    },
    {
      id: "peligro",
      label: `Peligro · desde ${danger} h seguidas`,
      detail: GLOSSARY["peligro-hongo"],
      left: dangerPct,
      width: Math.max(0, 100 - dangerPct),
      className: "bg-semaforo-rojo/85",
      accent: "#D93025",
    },
  ].filter((z) => z.width > 0.4);

  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5 text-sm font-extrabold">
        Humedad alta
        <span
          className="ml-auto text-xs font-bold"
          style={{ color: level === "verde" ? "#1E8E3E" : level === "amarillo" ? "#7a5a00" : "#D93025" }}
        >
          {SEMAFORO_LABEL[level]}
        </span>
      </div>
      <p className="mb-2 text-xs font-semibold text-ink-soft">Toca o pasa el mouse sobre cada color para ver qué significa</p>
      <GaugeZones
        zones={zones}
        markerPct={pos}
        markerLabel={streakHours === 1 ? "1 hora seguida" : `${streakHours} horas seguidas`}
        ariaLabel={`Barra de ${pathogen}: ${streakHours === 1 ? "1 hora" : `${streakHours} horas`} seguidas`}
      />
      <div className="mt-1 flex justify-between text-xs font-semibold text-ink-soft">
        <span>0 h</span>
        <span className="font-extrabold text-ink">{streakHours === 1 ? "1 h" : `${streakHours} h`}</span>
        <span>12+ h</span>
      </div>
      <p className="mt-2 text-sm font-semibold leading-snug text-ink">
        La racha más larga será de {streakHours === 1 ? "1 hora" : `${streakHours} horas`}. Necesita {need === 1 ? "1 hora" : `${need} horas`} o más.
      </p>
    </div>
  );
}
