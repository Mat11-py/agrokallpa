"use client";

import { useId, type CSSProperties } from "react";
import { SEMAFORO_LABEL } from "@/lib/glossary";
import { nightWeight, twilightWeight, type SkyKind } from "@/lib/forecast-day";
import type { CropId } from "@/lib/crops";
import type { Level } from "@/lib/types";

// ---------------------------------------------------------------------------
// Iconos de cielo (SVG, sin emoji)
// ---------------------------------------------------------------------------

const CLOUD_D = "M7 17h10.5a3.5 3.5 0 0 0 .2-7 5 5 0 0 0-9.6-1.2A4 4 0 0 0 7 17Z";

export function SkyIcon({ kind, className }: { kind: SkyKind; className?: string }) {
  const common = { className, viewBox: "0 0 24 24", fill: "none", "aria-hidden": true } as const;
  const stroke = { stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

  if (kind === "rain") {
    return (
      <svg {...common}>
        <path d="M7 14h10.5a3.5 3.5 0 0 0 .2-7 5 5 0 0 0-9.6-1.2A4 4 0 0 0 7 14Z" {...stroke} />
        <path d="M9 17.5v2.5M12.5 17v3.5M16 17.5v2.5" {...stroke} />
      </svg>
    );
  }
  if (kind === "cloud") {
    return (
      <svg {...common}>
        <path d={CLOUD_D} {...stroke} />
      </svg>
    );
  }
  if (kind === "partly") {
    return (
      <svg {...common}>
        <circle cx="8.5" cy="8.5" r="3" {...stroke} />
        <path d="M8.5 2.5v1.2M2.5 8.5h1.2M4.3 4.3l.9.9M12.7 4.3l-.9.9" {...stroke} />
        <path d="M9 20h8.5a3 3 0 0 0 .2-6 4.2 4.2 0 0 0-8-1A3.4 3.4 0 0 0 9 20Z" {...stroke} />
      </svg>
    );
  }
  if (kind === "moon") {
    return (
      <svg {...common}>
        <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z" {...stroke} />
      </svg>
    );
  }
  if (kind === "moon-cloud") {
    return (
      <svg {...common}>
        <path d="M13.5 3.5a5.2 5.2 0 0 0 5.6 7.6A5.5 5.5 0 1 1 13.5 3.5Z" {...stroke} />
        <path d="M8 20.5h8.5a3 3 0 0 0 .2-6 4.2 4.2 0 0 0-8-1A3.4 3.4 0 0 0 8 20.5Z" {...stroke} />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="3.8" {...stroke} />
      <path d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M5.6 18.4l1.7-1.7M16.7 7.3l1.7-1.7" {...stroke} />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Escena
// ---------------------------------------------------------------------------

export type ForecastSceneProps = {
  cropId: CropId;
  /** Hora de Perú, 0–23. */
  hour: number;
  rainProb: number;
  /** Nubosidad 0–100 (puede faltar). */
  cloudCover: number | null;
  windMs: number;
  /** Inclinación del viento en grados (+ derecha). */
  windLean: number;
  /** Humedad relativa 0–100 (no es probabilidad de lluvia). */
  rh: number;
  /** Nivel de helada en esta hora, de `hourFlags`. */
  frost: Level;
  hourLabel: string;
  tempLabel: string;
  phrase: string;
};

const W = 600;
const H = 280;

const CLOUDS = [
  { x: 70, y: 36, s: 1.25, o: 0.95 },
  { x: 380, y: 28, s: 1.1, o: 0.9 },
  { x: 230, y: 62, s: 1.5, o: 0.95 },
  { x: 470, y: 78, s: 1.0, o: 0.85 },
  { x: 10, y: 88, s: 1.05, o: 0.85 },
  { x: 320, y: 100, s: 1.2, o: 0.9 },
];

const STARS = Array.from({ length: 22 }, (_, i) => ({
  x: 24 + ((i * 83 + 17) % 552),
  y: 12 + ((i * 47 + 9) % 118),
  r: 0.9 + (i % 3) * 0.45,
  delay: (i % 7) * 0.45,
  dur: 2.4 + (i % 5) * 0.55,
}));

const DROPS = Array.from({ length: 36 }, (_, i) => ({
  x: 14 + ((i * 41 + 7) % 572),
  delay: ((i * 0.37) % 1.1).toFixed(2),
  dur: (0.75 + (i % 5) * 0.14).toFixed(2),
  staticY: 90 + ((i * 53) % 120),
  driftX: (4 + (i % 6) * 2.2).toFixed(1),
}));

const SPLASHES = Array.from({ length: 10 }, (_, i) => ({
  x: 40 + ((i * 61 + 13) % 520),
  delay: ((i * 0.41) % 1.2).toFixed(2),
  dur: (1.0 + (i % 3) * 0.15).toFixed(2),
}));

/** Posiciones del cultivo (de atrás hacia adelante). */
const PLANT_SPOTS = [
  { x: 205, y: 214, s: 0.85 },
  { x: 395, y: 216, s: 0.85 },
  { x: 300, y: 234, s: 1.2 },
];

const FROST_SPOTS: [number, number][] = [
  [-26, -20], [-14, -52], [0, -30], [12, -64], [24, -36], [-6, -78], [22, -14], [-22, -62], [6, -48],
];
const DEW_SPOTS: [number, number][] = [
  [-16, -34], [14, -40], [-8, -52], [8, -60], [0, -44], [20, -28], [-22, -24],
];

function arcPos(hh: number) {
  const t = Math.min(1, Math.max(0, (hh - 6) / 12));
  return { x: 150 + 300 * t, y: 182 - 124 * Math.sin(Math.PI * t) };
}

function Frost({ strength }: { strength: number }) {
  return (
    <g className="fs-fade" style={{ opacity: strength }}>
      <ellipse cx="0" cy="-44" rx="28" ry="26" fill="#EAF6FF" opacity="0.4" />
      {FROST_SPOTS.map(([x, y], i) => (
        <path
          key={i}
          transform={`translate(${x} ${y})`}
          d="M0 -5V5M-5 0H5M-3.5 -3.5L3.5 3.5M-3.5 3.5L3.5 -3.5"
          stroke="#F4FBFF"
          strokeWidth="1.5"
          strokeLinecap="round"
          className="fs-frost-spark"
          style={{ "--delay": `${(i % 5) * 0.35}s`, "--dur": `${2.1 + (i % 3) * 0.4}s` } as CSSProperties}
        />
      ))}
    </g>
  );
}

function Dew({ on }: { on: boolean }) {
  return (
    <g className="fs-fade" style={{ opacity: on ? 1 : 0 }}>
      {DEW_SPOTS.map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r="2.3"
          fill="#D6F0FF"
          stroke="#4FA9E3"
          strokeWidth="0.7"
          className="fs-dew"
          style={{ "--delay": `${(i % 4) * 0.4}s` } as CSSProperties}
        />
      ))}
    </g>
  );
}

function Papa() {
  return (
    <g>
      <ellipse cx="0" cy="2" rx="28" ry="7" fill="#6B4A2E" />
      <path d="M0 0V-40" stroke="#2E6B24" strokeWidth="3.4" strokeLinecap="round" />
      {[
        [-16, -34, -38], [16, -34, 38], [-11, -48, -24], [11, -48, 24], [0, -60, 0], [-20, -22, -52], [20, -22, 52],
      ].map(([x, y, r], i) => (
        <ellipse
          key={i}
          cx={x}
          cy={y}
          rx="12"
          ry="6.4"
          transform={`rotate(${r} ${x} ${y})`}
          fill={i % 2 ? "#3C8F3A" : "#2F7D32"}
        />
      ))}
    </g>
  );
}

function Flores() {
  const stems = [
    { x: -12, h: 58, c: "#FC8400" },
    { x: 0, h: 76, c: "#F2B600" },
    { x: 12, h: 50, c: "#FFD9B0" },
  ];
  return (
    <g>
      <ellipse cx="0" cy="2" rx="26" ry="6" fill="#6B4A2E" />
      {stems.map((s) => (
        <g key={s.x}>
          <path d={`M${s.x} 0 Q${s.x + 3} ${-s.h / 2} ${s.x} ${-s.h}`} stroke="#2E6B24" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <ellipse cx={s.x - 6} cy={-s.h * 0.35} rx="7" ry="3" transform={`rotate(-30 ${s.x - 6} ${-s.h * 0.35})`} fill="#3C8F3A" />
          <ellipse cx={s.x + 6} cy={-s.h * 0.55} rx="7" ry="3" transform={`rotate(30 ${s.x + 6} ${-s.h * 0.55})`} fill="#2F7D32" />
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <circle
              key={a}
              cx={s.x + 5.2 * Math.cos((a * Math.PI) / 180)}
              cy={-s.h + 5.2 * Math.sin((a * Math.PI) / 180)}
              r="3.6"
              fill={s.c}
            />
          ))}
          <circle cx={s.x} cy={-s.h} r="3" fill="#7A4A12" />
        </g>
      ))}
    </g>
  );
}

function Palta() {
  return (
    <g>
      <ellipse cx="0" cy="2" rx="22" ry="5" fill="#5A3E26" />
      <path d="M-4 0 L-3 -44 L3 -44 L4 0Z" fill="#6B4A2E" />
      <ellipse cx="-22" cy="-52" rx="22" ry="17" fill="#2B6232" />
      <ellipse cx="22" cy="-52" rx="22" ry="17" fill="#2B6232" />
      <ellipse cx="0" cy="-66" rx="31" ry="25" fill="#347A3B" />
      <ellipse cx="-8" cy="-74" rx="14" ry="10" fill="#3F8E45" opacity="0.8" />
      <ellipse cx="-14" cy="-46" rx="3.6" ry="5.2" fill="#2E2116" />
      <ellipse cx="16" cy="-58" rx="3.6" ry="5.2" fill="#2E2116" />
      <ellipse cx="2" cy="-50" rx="3.4" ry="4.8" fill="#2E2116" />
    </g>
  );
}

function Crop({ cropId }: { cropId: CropId }) {
  if (cropId === "flores") return <Flores />;
  if (cropId === "palta") return <Palta />;
  return <Papa />;
}

function cloudiness(rainProb: number, cloudCover: number | null) {
  const fromCover = cloudCover == null ? 0.12 : cloudCover / 100;
  return Math.min(1, Math.max(fromCover, (rainProb / 100) * 0.9));
}

export function ForecastScene({
  cropId,
  hour,
  rainProb,
  cloudCover,
  windMs,
  windLean,
  rh,
  frost,
  hourLabel,
  tempLabel,
  phrase,
}: ForecastSceneProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const night = nightWeight(hour);
  const twilight = twilightWeight(hour) * (1 - cloudiness(rainProb, cloudCover) * 0.5);
  const cloudy = cloudiness(rainProb, cloudCover);
  const cloudCount = cloudy < 0.12 ? 0 : Math.max(1, Math.round(cloudy * CLOUDS.length));
  const raining = rainProb >= 50;
  const dropCount = raining ? Math.round(10 + ((rainProb - 50) / 50) * 20) : 0;
  const sunUp = hour >= 6 && hour <= 18;
  const moonHour = hour >= 18 ? hour : hour + 24;
  const moonUp = moonHour >= 18 && moonHour <= 30;
  const sun = arcPos(Math.min(18.5, Math.max(5.5, hour)));
  const moon = arcPos(Math.min(30.5, Math.max(17.5, moonHour)) - 12);
  const frostStrength = frost === "rojo" ? 0.95 : frost === "amarillo" ? 0.6 : 0;
  const dew = rh >= 90;
  const cloudDur = Math.max(8, 28 - windMs * 3.2);
  const skew = -windLean * 0.9;
  const swayAmt = Math.max(1.2, Math.min(5.5, 1 + windMs * 0.55));
  const swayDur = Math.max(1.6, 3.4 - windMs * 0.18);
  const sunClear = sunUp ? Math.max(0, 1 - cloudy * 0.7) : 0;
  const splashCount = raining ? Math.min(SPLASHES.length, Math.round(4 + ((rainProb - 50) / 50) * 6)) : 0;

  return (
    <div className="card relative h-[280px] overflow-hidden">
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <linearGradient id={`${uid}day`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#62B0EA" />
            <stop offset="1" stopColor="#DDF0FC" />
          </linearGradient>
          <linearGradient id={`${uid}dusk`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#6E8FC4" />
            <stop offset="0.55" stopColor="#F4A266" />
            <stop offset="1" stopColor="#FCE0B0" />
          </linearGradient>
          <linearGradient id={`${uid}night`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0B1C32" />
            <stop offset="1" stopColor="#27496E" />
          </linearGradient>
          <radialGradient id={`${uid}sunGlow`} cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#FFE08A" stopOpacity="0.55" />
            <stop offset="1" stopColor="#FFB224" stopOpacity="0" />
          </radialGradient>
          <clipPath id={`${uid}rainclip`}>
            <rect x="0" y="0" width={W} height="240" />
          </clipPath>
        </defs>

        {/* Cielo: día, atardecer/amanecer, noche */}
        <rect width={W} height={H} fill={`url(#${uid}day)`} />
        <rect width={W} height={H} fill={`url(#${uid}dusk)`} className="fs-fade" style={{ opacity: twilight }} />
        <rect width={W} height={H} fill={`url(#${uid}night)`} className="fs-fade" style={{ opacity: night }} />
        <rect width={W} height={H} fill="#7C8B99" className="fs-fade" style={{ opacity: cloudy * 0.45 }} />
        <rect width={W} height={H} fill="#FFFFFF" className="fs-haze fs-fade" style={{ opacity: cloudy > 0.35 ? 1 : 0 }} />

        {/* Estrellas */}
        <g className="fs-fade" style={{ opacity: night * (1 - cloudy * 0.85) }}>
          {STARS.map((s, i) => (
            <circle
              key={i}
              cx={s.x}
              cy={s.y}
              r={s.r}
              fill="#FFFFFF"
              className="fs-star"
              style={{ "--delay": `${s.delay}s`, "--dur": `${s.dur}s` } as CSSProperties}
            />
          ))}
        </g>

        {/* Sol */}
        <g
          className="fs-move fs-fade"
          style={{
            transform: `translate(${sun.x}px, ${sun.y}px)`,
            opacity: sunClear,
          }}
        >
          <circle r="52" fill={`url(#${uid}sunGlow)`} className="fs-sun-pulse" />
          <g className="fs-sun-rays" opacity={0.55}>
            {[0, 45, 90, 135].map((a) => (
              <line
                key={a}
                x1="0"
                y1="-34"
                x2="0"
                y2="-46"
                stroke="#FFC857"
                strokeWidth="2.4"
                strokeLinecap="round"
                transform={`rotate(${a})`}
              />
            ))}
          </g>
          <circle r="26" fill="#FFC857" opacity="0.55" />
          <circle r="17" fill="#FFB224" />
        </g>

        {/* Luna */}
        <g
          className="fs-move fs-fade"
          style={{
            transform: `translate(${moon.x}px, ${moon.y}px)`,
            opacity: moonUp ? 1 - cloudy * 0.7 : 0,
          }}
        >
          <circle r="34" fill="#DCE8F5" opacity="0.12" className="fs-sun-pulse" />
          <path d="M5 -17A17 17 0 1 0 5 17A13 13 0 1 1 5 -17Z" fill="#F4F1DE" />
        </g>

        {/* Cordillera */}
        <path
          d="M0 280V150L50 118L100 140L170 78L230 125L300 92L370 130L440 70L510 120L560 98L600 128V280Z"
          fill="#B3CEE4"
        />
        <path d="M170 78L152 101L163 96L170 105L180 96L190 102Z" fill="#FFFFFF" opacity="0.9" />
        <path d="M440 70L421 96L433 91L441 100L451 91L462 97Z" fill="#FFFFFF" opacity="0.9" />
        <path d="M0 280V172L70 150L140 170L220 138L300 168L390 142L470 170L540 148L600 168V280Z" fill="#94B97F" />
        <path d="M0 280V205Q150 190 300 200T600 195V280Z" fill="#5E9441" />
        <path d="M0 238Q300 226 600 236M0 258Q300 247 600 256" stroke="#497E32" strokeWidth="2" fill="none" opacity="0.55" />
        <rect y="95" width={W} height="185" fill="#0A1A2C" className="fs-fade" style={{ opacity: night * 0.5 }} />

        {/* Escarcha en el suelo */}
        <g className="fs-fade" style={{ opacity: frostStrength }}>
          <ellipse cx="300" cy="238" rx="250" ry="9" fill="#F2FAFF" opacity="0.55" />
          <ellipse cx="300" cy="258" rx="280" ry="8" fill="#F2FAFF" opacity="0.4" />
        </g>

        {/* Cultivo (oscila con el viento) */}
        {PLANT_SPOTS.map((p, i) => (
          <g key={i} transform={`translate(${p.x} ${p.y}) scale(${p.s})`}>
            <g
              className="fs-sway"
              style={
                {
                  "--lean": `${windLean}deg`,
                  "--sway": `${swayAmt * (i === 2 ? 1 : 0.75)}deg`,
                  "--sway-dur": `${swayDur + i * 0.35}s`,
                } as CSSProperties
              }
            >
              <Crop cropId={cropId} />
              <Dew on={dew} />
              <Frost strength={frostStrength} />
            </g>
          </g>
        ))}
        <rect y="150" width={W} height="130" fill="#0A1A2C" className="fs-fade" style={{ opacity: night * 0.18 }} />

        {/* Nubes (parallax: capas rápidas y lentas) */}
        {CLOUDS.map((c, i) => (
          <g
            key={i}
            transform={`translate(${c.x} ${c.y}) scale(${c.s})`}
            className="fs-fade"
            style={{ opacity: i < cloudCount ? c.o : 0 }}
          >
            <g
              className={i % 2 === 0 ? "fs-drift" : "fs-drift-slow"}
              style={{ "--dur": `${cloudDur + i * 2.1}s` } as CSSProperties}
            >
              <g
                className="fs-move"
                style={{ transform: `skewX(${skew}deg)`, transformBox: "fill-box", transformOrigin: "50% 100%" }}
              >
                <path
                  d="M12 40C0 40-2 22 14 20C14 6 32 0 42 10C48-2 70-2 76 12C94 8 104 28 90 40Z"
                  fill={raining ? "#8C9AA8" : "#FFFFFF"}
                  opacity={raining ? 0.95 : 0.92}
                />
                <ellipse cx="28" cy="28" rx="18" ry="10" fill={raining ? "#9AA7B4" : "#F7FBFF"} opacity="0.55" />
              </g>
            </g>
          </g>
        ))}

        {/* Lluvia desde 50 % */}
        <g clipPath={`url(#${uid}rainclip)`}>
          {DROPS.map((d, i) => (
            <g key={i} className="fs-fade" style={{ opacity: i < dropCount ? 1 : 0 }}>
              <line
                x1={d.x}
                y1={86}
                x2={d.x + windLean * 0.7}
                y2={98}
                stroke="#5AA9E0"
                strokeWidth="1.8"
                strokeLinecap="round"
                className="fs-drop"
                style={
                  {
                    "--delay": `-${d.delay}s`,
                    "--dur": `${d.dur}s`,
                    "--static-y": `${d.staticY - 86}px`,
                    "--drift-x": `${d.driftX}px`,
                  } as CSSProperties
                }
              />
            </g>
          ))}
          {SPLASHES.map((s, i) => (
            <g key={`s-${i}`} className="fs-fade" style={{ opacity: i < splashCount ? 1 : 0 }}>
              <ellipse
                cx={s.x}
                cy={232}
                rx="7"
                ry="2.4"
                fill="none"
                stroke="#7EC4EA"
                strokeWidth="1.2"
                className="fs-splash"
                style={{ "--delay": `-${s.delay}s`, "--dur": `${s.dur}s` } as CSSProperties}
              />
            </g>
          ))}
        </g>
      </svg>

      <div className="pointer-events-none absolute left-3 top-3 max-w-[88%] rounded-2xl bg-white/90 px-3.5 py-2.5 shadow-[var(--shadow-card)] sm:left-4 sm:top-4">
        <p className="text-2xl font-extrabold leading-none tracking-tight text-ink sm:text-3xl">
          {hourLabel} <span className="text-ink-soft">·</span> {tempLabel}
        </p>
        <p className="mt-1.5 text-sm font-bold leading-snug text-ink sm:text-base">{phrase}</p>
        {frost !== "verde" ? (
          <p className={`level-chip level-${frost} mt-2 text-xs`} style={{ paddingBlock: "0.15rem" }}>Helada · {SEMAFORO_LABEL[frost]}</p>
        ) : null}
      </div>
    </div>
  );
}
