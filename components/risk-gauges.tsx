"use client";

import { HelpTip } from "@/components/help-tip";
import { CROP_THRESHOLDS } from "@/lib/crop-thresholds";
import { levelHelpTerm, SEMAFORO_LABEL } from "@/lib/glossary";
import { formatTempC } from "@/lib/format";
import type { CropId } from "@/lib/crops";
import type { Level } from "@/lib/types";

const T_MIN = -5;
const T_MAX = 20;
const H_MAX = 12;

function clamp01(v: number) {
  return Math.min(1, Math.max(0, v));
}

export function FrostThermometer({
  leafTempC,
  cropId,
  level,
}: {
  leafTempC: number;
  cropId: CropId;
  level: Level;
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
      ? `Faltan ${Math.round(gap)} °C para que tus ${th.shortName} se dañen`
      : `Tus ${th.shortName} están en zona de daño`;

  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5 text-sm font-extrabold">
        Termómetro de helada
        <HelpTip term={levelHelpTerm("helada", level)} />
        <span className="ml-auto text-xs font-bold" style={{ color: level === "verde" ? "#1E8E3E" : level === "amarillo" ? "#7a5a00" : "#D93025" }}>
          {SEMAFORO_LABEL[level]}
        </span>
      </div>
      <div className="relative h-4 overflow-hidden rounded-full bg-[#ece6d8]">
        <span className="absolute inset-y-0 left-0 bg-semaforo-rojo/80" style={{ width: `${damagePct}%` }} />
        <span
          className="absolute inset-y-0 bg-semaforo-ambar/80"
          style={{ left: `${damagePct}%`, width: `${Math.max(0, watchPct - damagePct)}%` }}
        />
        <span
          className="absolute inset-y-0 bg-semaforo-verde/70"
          style={{ left: `${watchPct}%`, width: `${Math.max(0, 100 - watchPct)}%` }}
        />
        <span
          className="risk-mark absolute top-1/2 h-5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#14301B] shadow"
          style={{ left: `${pos}%` }}
          title={formatTempC(leafTempC)}
        />
      </div>
      <div className="mt-1 flex justify-between text-xs font-semibold text-ink-soft">
        <span>−5 °C</span>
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

  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5 text-sm font-extrabold">
        {pathogen}
        <HelpTip term={levelHelpTerm("hongo", level)} />
        <span className="ml-auto text-xs font-bold" style={{ color: level === "verde" ? "#1E8E3E" : level === "amarillo" ? "#7a5a00" : "#D93025" }}>
          {SEMAFORO_LABEL[level]}
        </span>
      </div>
      <div className="relative h-4 overflow-hidden rounded-full bg-[#ece6d8]">
        <span className="absolute inset-y-0 left-0 bg-semaforo-verde/70" style={{ width: `${watchPct}%` }} />
        <span
          className="absolute inset-y-0 bg-semaforo-ambar/80"
          style={{ left: `${watchPct}%`, width: `${Math.max(0, dangerPct - watchPct)}%` }}
        />
        <span
          className="absolute inset-y-0 bg-semaforo-rojo/80"
          style={{ left: `${dangerPct}%`, width: `${Math.max(0, 100 - dangerPct)}%` }}
        />
        <span
          className="risk-mark absolute top-1/2 h-5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#14301B] shadow"
          style={{ left: `${pos}%` }}
          title={`${streakHours} h`}
        />
      </div>
      <div className="mt-1 flex justify-between text-xs font-semibold text-ink-soft">
        <span>0 h</span>
        <span>12+ h</span>
      </div>
      <p className="mt-2 text-sm font-semibold leading-snug text-ink">
        La racha más larga será de {streakHours} horas. El hongo necesita {need} o más.
      </p>
    </div>
  );
}
