"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFarm } from "@/components/farm-provider";
import { FrostThermometer, FungusBar } from "@/components/risk-gauges";
import { CROP_THRESHOLDS } from "@/lib/crop-thresholds";
import { CROPS, getCrop, type CropId } from "@/lib/crops";
import { DISTRICTS, getDistrict } from "@/lib/districts";
import { formatTempC } from "@/lib/format";
import { SEMAFORO_LABEL } from "@/lib/glossary";
import { decodeGrid, type DecodedGrid } from "@/lib/grid";
import { colorFor, MAP_LEGEND_ENDS, scaleRange } from "@/lib/map-colors";
import { gridCorners, renderGridRaster } from "@/lib/map-raster";
import { recommendedRules } from "@/lib/alert-rules";
import { buildTelegramAlertMessage } from "@/lib/telegram-alert-message";
import { templateMessage } from "@/lib/message";
import { gridPublicUrl } from "@/lib/supabase/public";
import type { ConsultBundle, Level } from "@/lib/types";

const GITHUB_URL = "https://github.com/Mat11-py/agrokallpa";
const HF_URL = "https://huggingface.co/Mat11py/agrokallpa-v8";

/** Hora UTC más cercana a la madrugada fría (5 a. m. en Perú). */
const TARGET_UTC_HOUR = 10;

type Bounds = { lat_min: number; lat_max: number; lon_min: number; lon_max: number };

/** Mismo dominio que usaba el mini mapa anterior (proporción 1:2 como el raster). */
const FALLBACK_BOUNDS: Bounds = { lat_min: -10.264, lat_max: -8.403, lon_min: -78.033, lon_max: -77.104 };

type Rasters = {
  global: string;
  local: string;
  bounds: Bounds;
  source: "grilla" | "distritos";
};

const STEPS = [
  { title: "El pronóstico mundial", short: "Mundial" },
  { title: "Nuestro modelo lo afina", short: "Modelo" },
  { title: "Lo traducimos a tu cultivo", short: "Tu cultivo" },
  { title: "Te avisamos", short: "Aviso" },
] as const;

/** Ilustración: valle + ladera + nevado caen en un solo cuadro de ~27 km. */
function GlobalCellAnim({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={
        compact
          ? "how-gfs flex h-full min-h-0 w-full flex-col"
          : "how-gfs mt-5 flex min-h-0 w-full flex-1 flex-col"
      }
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 420 320"
        className={compact ? "h-full w-full" : "h-full min-h-[280px] w-full flex-1"}
        preserveAspectRatio="xMidYMid meet"
        role="presentation"
      >
        <defs>
          <linearGradient id="how-gfs-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#DDF0FC" />
            <stop offset="1" stopColor="#F7F3E8" />
          </linearGradient>
        </defs>
        <rect width="420" height="320" rx="16" fill="url(#how-gfs-sky)" />

        {/* Relieve: valle · ladera · nevado (más alto para llenar el espacio) */}
        <path d="M16 268 L80 268 L130 188 L185 235 L255 95 L320 205 L375 70 L404 268 Z" fill="#94B97F" />
        <path d="M255 95 L238 128 L250 120 L258 138 L272 118 L288 130 Z" fill="#FFFFFF" opacity="0.95" />
        <path d="M375 70 L355 108 L368 100 L378 118 L392 96 L404 108 Z" fill="#FFFFFF" opacity="0.95" />
        <path d="M16 268 Q210 248 404 268 L404 300 L16 300 Z" fill="#5E9441" />
        <path d="M16 288 Q210 274 404 288" stroke="#497E32" strokeWidth="2" fill="none" opacity="0.45" />

        {/* Temps reales */}
        <g className="how-gfs-real">
          <g transform="translate(78 220)">
            <rect x="-28" y="-18" width="56" height="28" rx="10" fill="#FFFFFF" stroke="#78C000" strokeWidth="2" />
            <text textAnchor="middle" y="3" fontSize="15" fontWeight="800" fill="#00540C">
              14 °C
            </text>
            <text textAnchor="middle" y="36" fontSize="12" fontWeight="700" fill="#5c6b5f">
              Valle
            </text>
          </g>
          <g transform="translate(205 168)">
            <rect x="-28" y="-18" width="56" height="28" rx="10" fill="#FFFFFF" stroke="#F2B600" strokeWidth="2" />
            <text textAnchor="middle" y="3" fontSize="15" fontWeight="800" fill="#7a5a00">
              8 °C
            </text>
            <text textAnchor="middle" y="36" fontSize="12" fontWeight="700" fill="#5c6b5f">
              Ladera
            </text>
          </g>
          <g transform="translate(340 88)">
            <rect x="-28" y="-18" width="56" height="28" rx="10" fill="#FFFFFF" stroke="#0078CC" strokeWidth="2" />
            <text textAnchor="middle" y="3" fontSize="15" fontWeight="800" fill="#0078CC">
              −2 °C
            </text>
            <text textAnchor="middle" y="36" fontSize="12" fontWeight="700" fill="#5c6b5f">
              Nevado
            </text>
          </g>
        </g>

        {/* Cuadro GFS ~27 km */}
        <g className="how-gfs-cell">
          <rect
            x="36"
            y="36"
            width="348"
            height="248"
            rx="14"
            fill="#0078CC"
            fillOpacity="0.12"
            stroke="#0078CC"
            strokeWidth="3"
            strokeDasharray="10 7"
          />
          <text x="210" y="62" textAnchor="middle" fontSize="14" fontWeight="800" fill="#0078CC">
            Un cuadro de ~27 km
          </text>
        </g>

        {/* Promedio frío que “ve” el modelo mundial */}
        <g className="how-gfs-avg">
          <rect x="128" y="138" width="164" height="58" rx="14" fill="#14301B" />
          <text x="210" y="162" textAnchor="middle" fontSize="13" fontWeight="700" fill="#EEF7DC">
            El modelo ve solo
          </text>
          <text x="210" y="184" textAnchor="middle" fontSize="22" fontWeight="800" fill="#FFFFFF">
            4 °C
          </text>
        </g>
      </svg>
      {compact ? null : (
        <p className="mt-2 shrink-0 text-sm font-semibold text-ink-soft sm:text-base">
          Valle, ladera y nevado quedan en el mismo cuadro: el promedio sale más frío que el fondo del valle.
        </p>
      )}
    </div>
  );
}

/** Ilustración: un cuadro ~27 km se parte en celdas ~3 km con el relieve. */
function LocalRefineAnim({ compact = false }: { compact?: boolean }) {
  const cells = [
    { x: 48, y: 52, t: "−1 °C", fill: "#7AB8E8" },
    { x: 156, y: 52, t: "1 °C", fill: "#9EC9F0" },
    { x: 264, y: 52, t: "−2 °C", fill: "#5A9FD6" },
    { x: 48, y: 126, t: "8 °C", fill: "#F2D060" },
    { x: 156, y: 126, t: "7 °C", fill: "#E8C24A" },
    { x: 264, y: 126, t: "3 °C", fill: "#B8D4E8" },
    { x: 48, y: 200, t: "14 °C", fill: "#78C000" },
    { x: 156, y: 200, t: "12 °C", fill: "#8BC634" },
    { x: 264, y: 200, t: "9 °C", fill: "#C5D96A" },
  ] as const;

  return (
    <div
      className={
        compact
          ? "how-refine flex h-full min-h-0 w-full flex-col"
          : "how-refine mt-5 flex min-h-0 w-full flex-1 flex-col"
      }
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 420 320"
        className={compact ? "h-full w-full" : "h-full min-h-[280px] w-full flex-1"}
        preserveAspectRatio="xMidYMid meet"
        role="presentation"
      >
        <defs>
          <linearGradient id="how-refine-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#DDF0FC" />
            <stop offset="1" stopColor="#F7F3E8" />
          </linearGradient>
        </defs>
        <rect width="420" height="320" rx="16" fill="url(#how-refine-sky)" />

        <path d="M16 268 L80 268 L130 188 L185 235 L255 95 L320 205 L375 70 L404 268 Z" fill="#94B97F" />
        <path d="M255 95 L238 128 L250 120 L258 138 L272 118 L288 130 Z" fill="#FFFFFF" opacity="0.95" />
        <path d="M375 70 L355 108 L368 100 L378 118 L392 96 L404 108 Z" fill="#FFFFFF" opacity="0.95" />
        <path d="M16 268 Q210 248 404 268 L404 300 L16 300 Z" fill="#5E9441" />

        {/* Cuadro grueso (~27 km) */}
        <g className="how-refine-coarse">
          <rect x="40" y="48" width="340" height="236" rx="14" fill="#0078CC" fillOpacity="0.28" stroke="#0078CC" strokeWidth="3" />
          <text x="210" y="78" textAnchor="middle" fontSize="14" fontWeight="800" fill="#0078CC">
            Un cuadro de ~27 km
          </text>
          <rect x="148" y="148" width="124" height="48" rx="12" fill="#14301B" />
          <text x="210" y="178" textAnchor="middle" fontSize="20" fontWeight="800" fill="#FFFFFF">
            4 °C
          </text>
        </g>

        {/* Rejilla fina (~3 km) */}
        <g className="how-refine-fine">
          {cells.map((c) => (
            <g key={`${c.x}-${c.y}`}>
              <rect
                x={c.x}
                y={c.y}
                width="100"
                height="68"
                rx="10"
                fill={c.fill}
                fillOpacity="0.72"
                stroke="#14301B"
                strokeOpacity="0.35"
                strokeWidth="1.5"
              />
              <text x={c.x + 50} y={c.y + 40} textAnchor="middle" fontSize="15" fontWeight="800" fill="#14301B">
                {c.t}
              </text>
            </g>
          ))}
          <text x="210" y="36" textAnchor="middle" fontSize="14" fontWeight="800" fill="#00540C">
            Celdas de ~3 km
          </text>
        </g>

        <g className="how-refine-badge">
          <rect x="118" y="278" width="184" height="32" rx="12" fill="#FFFFFF" stroke="#78C000" strokeWidth="2" />
          <text x="210" y="299" textAnchor="middle" fontSize="13" fontWeight="800" fill="#00540C">
            Ajuste con el relieve
          </text>
        </g>
      </svg>
      {compact ? null : (
        <p className="mt-2 shrink-0 text-sm font-semibold text-ink-soft sm:text-base">
          El modelo local parte el cuadro grande y asigna una temperatura distinta a valle, ladera y nevado.
        </p>
      )}
    </div>
  );
}

function pickHourIndex(grid: DecodedGrid) {
  const hours = grid.meta.hours_utc ?? [];
  let best = 0;
  let bestDist = Infinity;
  hours.forEach((raw, i) => {
    const d = new Date(raw);
    const h = Number.isNaN(d.getTime()) ? parseInt(String(raw).slice(0, 2), 10) : d.getUTCHours();
    if (Number.isNaN(h)) return;
    const diff = Math.abs(h - TARGET_UTC_HOUR);
    const dist = Math.min(diff, 24 - diff);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  });
  return best;
}

/** Raster aproximado a partir de las mínimas por distrito (si la grilla no carga). */
function fallbackRasters(forecasts: ConsultBundle["forecasts"]): Rasters {
  const mins = new Map<string, { local: number | null; global: number | null }>();
  for (const row of forecasts) {
    const prev = mins.get(row.district_id) ?? { local: null, global: null };
    prev.local = prev.local == null ? row.t_c : Math.min(prev.local, row.t_c);
    if (row.t_ref27_c != null) prev.global = prev.global == null ? row.t_ref27_c : Math.min(prev.global, row.t_ref27_c);
    mins.set(row.district_id, prev);
  }
  const pts = DISTRICTS.map((d) => ({ lat: d.lat, lon: d.lon, ...(mins.get(d.id) ?? { local: null, global: null }) }));
  const b = FALLBACK_BOUNDS;
  const { min, max } = scaleRange("t_c");
  const W = 140;
  const H = 280;

  function paint(kind: "local" | "global") {
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    const img = ctx.createImageData(W, H);
    const valid = pts.filter((p) => p[kind] != null);
    // El global se ve en bloques grandes: se agrupan los píxeles en celdas de ~27 px.
    const cell = kind === "global" ? 35 : 1;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const cx = Math.floor(x / cell) * cell + cell / 2;
        const cy = Math.floor(y / cell) * cell + cell / 2;
        const lon = b.lon_min + (cx / W) * (b.lon_max - b.lon_min);
        const lat = b.lat_max - (cy / H) * (b.lat_max - b.lat_min);
        let wSum = 0;
        let vSum = 0;
        if (valid.length) {
          if (kind === "global") {
            let best = valid[0];
            let bestD = Infinity;
            for (const p of valid) {
              const d = (p.lat - lat) ** 2 + (p.lon - lon) ** 2;
              if (d < bestD) {
                bestD = d;
                best = p;
              }
            }
            wSum = 1;
            vSum = best.global as number;
          } else {
            for (const p of valid) {
              const d = (p.lat - lat) ** 2 + (p.lon - lon) ** 2 + 1e-6;
              const w = 1 / (d * d);
              wSum += w;
              vSum += w * (p.local as number);
            }
          }
        }
        const value = wSum ? vSum / wSum : 10;
        const [r, g, bl] = colorFor("t_c", value, min, max);
        const o = (y * W + x) * 4;
        img.data[o] = r;
        img.data[o + 1] = g;
        img.data[o + 2] = bl;
        img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL("image/png");
  }

  return { global: paint("global"), local: paint("local"), bounds: b, source: "distritos" };
}

function legendGradient() {
  const { min, max } = scaleRange("t_c");
  const stops = Array.from({ length: 10 }, (_, i) => {
    const t = i / 9;
    const [r, g, b] = colorFor("t_c", min + (max - min) * t, min, max);
    return `rgb(${r},${g},${b}) ${Math.round(t * 100)}%`;
  });
  return `linear-gradient(to right, ${stops.join(", ")})`;
}

function ColorLegend() {
  const { min, max } = scaleRange("t_c");
  return (
    <div className="mt-3 w-full">
      <div className="h-3 w-full rounded-full border border-card-border" style={{ background: legendGradient() }} />
      <div className="mt-1.5 flex justify-between gap-3 text-sm font-semibold text-ink-soft">
        <span className="text-left">
          {min} °C
          <span className="mt-0.5 block font-extrabold text-ink">{MAP_LEGEND_ENDS.t_c.bottom}</span>
        </span>
        <span className="text-right">
          {max} °C
          <span className="mt-0.5 block font-extrabold text-ink">{MAP_LEGEND_ENDS.t_c.top}</span>
        </span>
      </div>
    </div>
  );
}

function DomainMap({
  rasters,
  mode,
  split,
  onSplit,
  district,
  compact = false,
}: {
  rasters: Rasters | null;
  mode: "global" | "compare";
  split: number;
  onSplit?: (v: number) => void;
  district: { name: string; lat: number; lon: number };
  compact?: boolean;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  function setFromClientX(clientX: number) {
    const el = hostRef.current;
    if (!el || !onSplit) return;
    const r = el.getBoundingClientRect();
    onSplit(Math.min(0.85, Math.max(0.15, (clientX - r.left) / r.width)));
  }

  if (!rasters) {
    return (
      <div
        className={`mx-auto flex w-full items-center justify-center rounded-xl border border-card-border bg-cream p-4 text-center text-base font-semibold text-ink-soft ${
          compact ? "h-full min-h-0" : "min-h-[320px] min-w-[320px] max-w-md"
        }`}
        role="status"
      >
        Cargando el mapa del pronóstico…
      </div>
    );
  }
  const b = rasters.bounds;
  const left = ((district.lon - b.lon_min) / (b.lon_max - b.lon_min)) * 100;
  const top = ((b.lat_max - district.lat) / (b.lat_max - b.lat_min)) * 100;
  const clamp = (v: number) => Math.min(96, Math.max(4, v));
  const splitPct = Math.round(split * 100);

  return (
    <div className={compact ? "mx-auto flex h-full w-auto max-h-full flex-col" : "mx-auto w-full min-w-[320px] max-w-md"}>
      <div
        ref={hostRef}
        className={`relative select-none overflow-hidden rounded-xl border border-card-border bg-[#d8d8d8] ${
          compact ? "mx-auto aspect-[1/2] h-full max-h-full w-auto" : "aspect-[1/2] w-full"
        } ${mode === "compare" ? "cursor-col-resize touch-none" : ""}`}
        role="img"
        aria-label={
          mode === "global"
            ? "Mapa de temperatura del pronóstico mundial sobre el Callejón de Huaylas"
            : `Comparación: pronóstico mundial a la izquierda (${splitPct} %) y AgroKallpa a la derecha`
        }
        onPointerDown={
          mode === "compare"
            ? (e) => {
                e.preventDefault();
                dragging.current = true;
                e.currentTarget.setPointerCapture?.(e.pointerId);
                setFromClientX(e.clientX);
              }
            : undefined
        }
        onPointerMove={
          mode === "compare"
            ? (e) => {
                if (dragging.current) setFromClientX(e.clientX);
              }
            : undefined
        }
        onPointerUp={() => {
          dragging.current = false;
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={mode === "global" ? rasters.global : rasters.local}
          alt=""
          className={`pointer-events-none absolute inset-0 h-full w-full object-fill select-none [-webkit-user-drag:none] ${
            mode === "global" ? "[image-rendering:pixelated]" : "[image-rendering:auto]"
          }`}
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
        />
        {mode === "compare" ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={rasters.global}
              alt=""
              className="pointer-events-none absolute inset-0 h-full w-full object-fill select-none [image-rendering:pixelated] [-webkit-user-drag:none]"
              style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
              draggable={false}
              onDragStart={(e) => e.preventDefault()}
            />
            <span
              className="pointer-events-none absolute inset-y-0 z-10 w-1 -translate-x-1/2 bg-brand-green-900"
              style={{ left: `${splitPct}%` }}
              aria-hidden
            >
              <span className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand-green-900 shadow" />
            </span>
          </>
        ) : null}
        <span
          className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand-green-900 shadow"
          style={{ left: `${clamp(left)}%`, top: `${clamp(top)}%` }}
          aria-hidden
        />
      </div>
      {compact ? null : (
        <>
          <p className="mt-1 text-sm font-semibold text-ink-soft">
            <span aria-hidden>● </span>
            {district.name}
          </p>
          <ColorLegend />
        </>
      )}
    </div>
  );
}

function LevelChip({ level }: { level: Level }) {
  return (
    <span className={`level-${level} inline-flex items-center rounded-full px-3 py-1 text-sm font-extrabold`}>
      {SEMAFORO_LABEL[level]}
    </span>
  );
}

function thresholdCopy(cropId: CropId) {
  const th = CROP_THRESHOLDS[cropId];
  const frost =
    th.frostWatchC > th.frostDamageC
      ? `Atento por debajo de ${th.frostWatchC} °C y Peligro por debajo de ${th.frostDamageC} °C.`
      : `Peligro por debajo de ${th.frostDamageC} °C.`;
  return frost;
}

export function HowBoard() {
  const { bundle, districtId, cropId } = useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);

  const [step, setStep] = useState(0);
  const [split, setSplit] = useState(0.5);
  const [demoCropId, setDemoCropId] = useState<CropId>(crop.id);
  const [rasters, setRasters] = useState<Rasters | null>(null);
  const [mobilePane, setMobilePane] = useState<"ejemplo" | "mapa">("ejemplo");
  const [moreOpen, setMoreOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const demoCrop = getCrop(demoCropId);
  const forecasts = bundle.forecasts;

  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(async () => {
        const url = gridPublicUrl();
        if (!url) throw new Error("sin url");
        const res = await fetch(`${url}?v=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) throw new Error("grilla");
        const grid = await decodeGrid(await res.arrayBuffer());
        const hour = pickHourIndex(grid);
        // Global: todo el dominio con la temperatura de referencia (~27 km).
        const global = renderGridRaster(grid, "t_c", hour, {
          useRefLeft: true,
          compareSplit: 1,
          nearest: true,
          gfsBlocks: true,
        });
        // AgroKallpa: todo el dominio con el modelo (~3 km).
        const local = renderGridRaster(grid, "t_c", hour, { useRefLeft: false });
        if (!global || !local) throw new Error("raster");
        const [[west, north], , [east, south]] = gridCorners(grid);
        const next: Rasters = {
          global,
          local,
          bounds: { lat_min: south, lat_max: north, lon_min: west, lon_max: east },
          source: "grilla",
        };
        if (!cancelled) setRasters(next);
      })
      .catch(() => {
        if (!cancelled) setRasters(fallbackRasters(forecasts));
      });
    return () => {
      cancelled = true;
    };
  }, [forecasts]);

  const semaforo = bundle.semaforos.find((row) => row.district_id === district.id && row.crop_id === crop.id);
  const demoSemaforo = bundle.semaforos.find((row) => row.district_id === district.id && row.crop_id === demoCrop.id);
  const details = semaforo?.details;

  const telegramText = useMemo(() => {
    if (!details) {
      return `🌱 AgroKallpa · ${district.name} · ${crop.name}\n🟢 ${SEMAFORO_LABEL.verde}: todo tranquilo por ahora`;
    }
    const hours = forecasts.filter((row) => row.district_id === district.id);
    try {
      return buildTelegramAlertMessage({
        districtId: district.id,
        districtName: district.name,
        cropId: crop.id,
        details,
        rules: recommendedRules(),
        hours,
      });
    } catch {
      return templateMessage(district.name, details);
    }
  }, [details, district.id, district.name, crop.id, crop.name, forecasts]);

  const last = STEPS.length - 1;
  const heading = "text-2xl font-extrabold tracking-tight";
  const phrase = "mt-3 max-w-[60ch] text-xl font-semibold leading-snug text-ink";
  const detail = "mt-3 max-w-[60ch] text-base leading-relaxed text-ink-soft";

  const stepPhrases = [
    "Los pronósticos mundiales ven el Callejón de Huaylas como pocos cuadros grandes: mezclan el valle, la ladera y el nevado.",
    "AgroKallpa baja esa información a celdas de 3 km y las ajusta con el relieve real.",
    "Cada cultivo aguanta distinto el frío y la humedad, así que la misma noche da un semáforo diferente.",
    "Cuando el semáforo cambia para tu distrito y tu cultivo, te escribimos por Telegram.",
  ];
  const stepDetails = [
    `El modelo global (GFS) mira el clima en celdas de unos 27 km. En el mapa, cada cuadro grande tiene una sola temperatura, aunque dentro haya fondo de valle, chacras en ladera y hielo del nevado.${
      rasters?.source === "distritos" ? " Esta vista es aproximada: la armamos con las mínimas de cada distrito." : ""
    } El pronóstico mundial promedia en cada cuadro alturas mucho mayores que el fondo del valle; por eso marca más frío.`,
    `Con celdas nueve veces más finas por lado, el modelo separa el fondo frío del valle de las laderas más templadas. Arrastra la línea sobre el mapa: a la izquierda ves el pronóstico mundial y a la derecha AgroKallpa, con la misma escala de color.${
      details
        ? ` En ${district.name}, la mínima local es ${formatTempC(details.s1.t_min_2m)}${
            details.s1.t_ref27_c == null ? "." : ` frente a ${formatTempC(details.s1.t_ref27_c)} del pronóstico mundial.`
          }`
        : ""
    }`,
    `Tres niveles, siempre los mismos: ${SEMAFORO_LABEL.verde} (puedes estar tranquilo), ${SEMAFORO_LABEL.amarillo} (revisa esta noche) y ${SEMAFORO_LABEL.rojo} (protege tu cultivo). Elige un cultivo y mira cómo cambian los umbrales y el hongo vigilado.`,
    `Actualizamos el pronóstico cada 6 horas. El mensaje es corto y en lenguaje de chacra: qué riesgo hay, a qué hora, y un enlace al detalle. Así se vería hoy para ${district.name} · ${crop.name}.`,
  ];

  function goStep(next: number) {
    setStep(Math.min(last, Math.max(0, next)));
    setMoreOpen(false);
    setMobilePane("ejemplo");
  }

  const hasMapToggle = step === 0 || step === 1;

  return (
    <main id="contenido" className="mx-auto w-full max-w-5xl px-4 py-5 pb-28 sm:py-8 md:pb-8">
      <h1 className="text-3xl font-extrabold tracking-tight">Cómo funciona</h1>
      <p className="mt-1 max-w-[65ch] text-base text-ink-soft">
        En cuatro pasos: de un pronóstico mundial a un aviso en tu celular.
      </p>

      <section className="card mt-6 p-4 sm:p-6" aria-label="Cómo funciona, paso a paso">
        <nav
          aria-label="Pasos"
          className="sticky top-0 z-20 -mx-4 border-b border-card-border bg-card/95 px-4 py-3 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none"
        >
          <ol className="flex items-start justify-between gap-2">
            {STEPS.map((s, i) => {
              const active = i === step;
              const done = i < step;
              return (
                <li key={s.title} className="flex flex-1 flex-col items-center text-center">
                  <button
                    type="button"
                    onClick={() => goStep(i)}
                    aria-current={active ? "step" : undefined}
                    aria-label={`Paso ${i + 1}: ${s.title}`}
                    className={`flex h-11 w-11 items-center justify-center rounded-full border-2 text-base font-extrabold transition-colors ${
                      active
                        ? "border-brand-green-900 bg-brand-green-900 text-white"
                        : done
                          ? "border-brand-lime-500 bg-brand-lime-soft text-brand-green-900"
                          : "border-card-border bg-card text-ink-soft hover:border-brand-green-900"
                    }`}
                  >
                    {i + 1}
                  </button>
                  <span
                    className={`mt-1 hidden text-sm font-bold leading-tight sm:block ${active ? "text-ink" : "text-ink-soft"}`}
                  >
                    {s.short}
                  </span>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Móvil: caja 300px + frase + Ver más */}
        <div
          className="mt-4 md:hidden"
          onTouchStart={(e) => {
            touchStartX.current = e.changedTouches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            const start = touchStartX.current;
            touchStartX.current = null;
            if (start == null) return;
            const dx = (e.changedTouches[0]?.clientX ?? start) - start;
            if (Math.abs(dx) < 56) return;
            if (dx < 0) goStep(step + 1);
            else goStep(step - 1);
          }}
        >
          <h2 className="text-xl font-extrabold tracking-tight">
            {step + 1} · {STEPS[step].title}
          </h2>
          <div className="mt-3 flex h-[300px] flex-col overflow-hidden rounded-2xl border border-card-border bg-cream">
            {hasMapToggle ? (
              <div className="flex shrink-0 gap-1 border-b border-card-border p-1" role="tablist" aria-label="Vista">
                {(
                  [
                    ["ejemplo", "Ejemplo"],
                    ["mapa", "Mapa real"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={mobilePane === id}
                    className={`min-h-10 flex-1 rounded-xl text-sm font-extrabold ${
                      mobilePane === id ? "bg-brand-green-900 text-white" : "text-ink-soft"
                    }`}
                    onClick={() => setMobilePane(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="min-h-0 flex-1 p-2">
              {step === 0 && mobilePane === "ejemplo" ? <GlobalCellAnim compact /> : null}
              {step === 0 && mobilePane === "mapa" ? (
                <DomainMap rasters={rasters} mode="global" split={1} district={district} compact />
              ) : null}
              {step === 1 && mobilePane === "ejemplo" ? <LocalRefineAnim compact /> : null}
              {step === 1 && mobilePane === "mapa" ? (
                <DomainMap rasters={rasters} mode="compare" split={split} onSplit={setSplit} district={district} compact />
              ) : null}
              {step === 2 ? (
                <div className="flex h-full flex-col gap-2 overflow-auto">
                  <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Cultivo">
                    {CROPS.map((c) => {
                      const on = c.id === demoCrop.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => setDemoCropId(c.id)}
                          className={`rounded-full border px-2.5 py-1 text-xs font-bold ${
                            on ? "border-brand-green-900 bg-brand-green-900 text-white" : "border-card-border bg-card"
                          }`}
                        >
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                  {demoSemaforo ? (
                    <div className="min-h-0 flex-1 overflow-auto rounded-xl bg-card p-2 text-sm">
                      <FrostThermometer leafTempC={demoSemaforo.details.s1.t_min_2m} cropId={demoCrop.id} level={demoSemaforo.s1_level} />
                    </div>
                  ) : (
                    <p className="text-sm text-ink-soft">Sin semáforo para este cultivo.</p>
                  )}
                </div>
              ) : null}
              {step === 3 ? (
                <div className="h-full overflow-auto rounded-xl bg-brand-lime-soft/60 p-2">
                  <div className="rounded-2xl border border-card-border bg-card p-3 text-sm leading-relaxed shadow-sm">
                    <p className="whitespace-pre-line break-words">{telegramText}</p>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
          <p className="mt-3 text-lg font-semibold leading-snug text-ink">{stepPhrases[step]}</p>
          <button
            type="button"
            className="mt-2 text-sm font-extrabold text-brand-green-900 underline"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((v) => !v)}
          >
            {moreOpen ? "Ver menos" : "Ver más"}
          </button>
          {moreOpen ? <p className="mt-2 text-base leading-relaxed text-ink-soft">{stepDetails[step]}</p> : null}
        </div>

        <div className="mt-6 hidden gap-6 md:grid md:grid-cols-[1fr_auto] md:items-stretch" aria-live="polite">
          {step === 0 ? (
            <>
              <div className="flex min-h-0 flex-col">
                <h2 className={heading}>1 · {STEPS[0].title}</h2>
                <p className={phrase}>
                  Los pronósticos mundiales ven el Callejón de Huaylas como pocos cuadros grandes: mezclan el valle,
                  la ladera y el nevado.
                </p>
                <p className={detail}>
                  El modelo global (GFS) mira el clima en celdas de unos 27 km. En el mapa, cada cuadro grande tiene
                  una sola temperatura, aunque dentro haya fondo de valle, chacras en ladera y hielo del nevado.
                  {rasters?.source === "distritos"
                    ? " Esta vista es aproximada: la armamos con las mínimas de cada distrito."
                    : ""}
                </p>
                <p className={`${detail} mt-3`}>
                  El pronóstico mundial promedia en cada cuadro alturas mucho mayores que el fondo del valle; por eso
                  marca más frío.
                </p>
                <GlobalCellAnim />
              </div>
              <DomainMap rasters={rasters} mode="global" split={1} district={district} />
            </>
          ) : null}

          {step === 1 ? (
            <>
              <div className="flex min-h-0 flex-col">
                <h2 className={heading}>2 · {STEPS[1].title}</h2>
                <p className={phrase}>
                  AgroKallpa baja esa información a celdas de 3 km y las ajusta con el relieve real.
                </p>
                <p className={detail}>
                  Con celdas nueve veces más finas por lado, el modelo separa el fondo frío del valle de las laderas
                  más templadas. Arrastra la línea sobre el mapa: a la izquierda ves el pronóstico mundial y a la
                  derecha AgroKallpa, con la misma escala de color.
                </p>
                {details ? (
                  <p className="mt-4 max-w-[60ch] rounded-xl bg-cream p-3 text-base text-ink">
                    En {district.name}, la mínima local es <strong>{formatTempC(details.s1.t_min_2m)}</strong>
                    {details.s1.t_ref27_c == null
                      ? "."
                      : ` frente a ${formatTempC(details.s1.t_ref27_c)} del pronóstico mundial.`}
                  </p>
                ) : null}
                <LocalRefineAnim />
              </div>
              <DomainMap rasters={rasters} mode="compare" split={split} onSplit={setSplit} district={district} />
            </>
          ) : null}

          {step === 2 ? (
            <div className="md:col-span-2">
              <h2 className={heading}>3 · {STEPS[2].title}</h2>
              <p className={phrase}>
                Cada cultivo aguanta distinto el frío y la humedad, así que la misma noche da un semáforo diferente.
              </p>
              <p className={detail}>
                Tres niveles, siempre los mismos: <strong>{SEMAFORO_LABEL.verde}</strong> (puedes estar tranquilo),{" "}
                <strong>{SEMAFORO_LABEL.amarillo}</strong> (revisa esta noche) y{" "}
                <strong>{SEMAFORO_LABEL.rojo}</strong> (protege tu cultivo). Elige un cultivo y mira cómo cambian los
                umbrales y el hongo vigilado.
              </p>

              <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Cultivo">
                {CROPS.map((c) => {
                  const on = c.id === demoCrop.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setDemoCropId(c.id)}
                      className={`min-h-11 rounded-full border-2 px-4 py-2 text-base font-bold transition-colors ${
                        on
                          ? "border-brand-green-900 bg-brand-green-900 text-white"
                          : "border-card-border bg-card text-ink hover:border-brand-green-900"
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-soft">
                <LevelChip level="verde" />
                <LevelChip level="amarillo" />
                <LevelChip level="rojo" />
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2 [&_.text-xs]:text-sm [&_button]:h-6 [&_button]:w-6 [&_button]:text-sm">
                {demoSemaforo ? (
                  <>
                    <div className="rounded-xl border border-card-border bg-cream/70 p-4">
                      <FrostThermometer
                        leafTempC={demoSemaforo.details.s1.t_min_2m}
                        cropId={demoCrop.id}
                        level={demoSemaforo.s1_level}
                      />
                      <p className="mt-2 text-base text-ink-soft">{thresholdCopy(demoCrop.id)}</p>
                    </div>
                    <div className="rounded-xl border border-card-border bg-cream/70 p-4">
                      <FungusBar
                        streakHours={demoSemaforo.details.s2.streak_hours}
                        cropId={demoCrop.id}
                        level={demoSemaforo.s2_level}
                        pathogen={demoCrop.pathogen}
                      />
                      <p className="mt-2 text-base text-ink-soft">
                        Vigilamos {demoCrop.pathogen.toLowerCase()}: Atento desde{" "}
                        {CROP_THRESHOLDS[demoCrop.id].fungusHoursWatch} h húmedas seguidas y Peligro desde{" "}
                        {CROP_THRESHOLDS[demoCrop.id].fungusHoursDanger} h.
                      </p>
                    </div>
                  </>
                ) : (
                  <p className="text-base text-ink-soft md:col-span-2">
                    Aún no hay semáforo para {district.name} · {demoCrop.name}. Prueba con otro cultivo.
                  </p>
                )}
              </div>
              <p className="mt-3 text-sm font-semibold text-ink-soft">
                Datos de {district.name} · {demoCrop.name}. Los umbrales son referenciales.
              </p>
            </div>
          ) : null}

          {step === 3 ? (
            <>
              <div className="flex min-h-0 flex-col justify-between gap-4">
                <div>
                  <h2 className={heading}>4 · {STEPS[3].title}</h2>
                  <p className={phrase}>
                    Cuando el semáforo cambia para tu distrito y tu cultivo, te escribimos por Telegram.
                  </p>
                  <p className={detail}>
                    Actualizamos el pronóstico cada 6 horas. El mensaje es corto y en lenguaje de chacra: qué riesgo hay,
                    a qué hora, y un enlace al detalle. Así se vería hoy para {district.name} · {crop.name}.
                  </p>
                </div>
                <div className="relative mr-auto flex w-full max-w-[420px] items-start gap-0 pl-0">
                  <div className="kallpa-stage relative z-10 w-[200px] shrink-0">
                    <div className="kallpa-idle">
                      <Image
                        src="/brand/mascota-agrokallpa.webp"
                        alt="Kallpa, el asistente de AgroKallpa"
                        width={720}
                        height={900}
                        className="h-[220px] w-auto object-contain"
                      />
                    </div>
                    <span className="kallpa-shadow" aria-hidden />
                  </div>
                  <div
                    className="kallpa-bubble relative z-20 mt-[4.5rem] -ml-3 max-w-[13.5rem] rounded-2xl rounded-bl-md border border-card-border bg-card px-3.5 py-3 text-sm font-extrabold leading-snug text-brand-green-900 shadow-[var(--shadow-card)]"
                    role="note"
                  >
                    <span
                      className="absolute -left-2 top-5 h-3.5 w-3.5 rotate-45 border-b border-l border-card-border bg-card"
                      aria-hidden
                    />
                    Kallpa te avisa cuando hay que mirar la chacra
                  </div>
                </div>
              </div>
              <div
                className="mx-auto flex w-full max-w-[300px] items-stretch rounded-[2rem] border-4 border-brand-green-900 bg-brand-green-900 p-1.5 shadow-lg"
                role="img"
                aria-label="Ejemplo de mensaje de Telegram de AgroKallpa"
              >
                <div className="overflow-hidden rounded-[1.5rem] bg-cream">
                  <div className="flex items-center gap-2 bg-brand-green-900 px-3 py-2 text-white">
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-lime-500 text-base font-extrabold text-brand-green-900"
                      aria-hidden
                    >
                      A
                    </span>
                    <span className="text-base font-extrabold">AgroKallpa</span>
                  </div>
                  <div className="min-h-[300px] bg-brand-lime-soft/60 p-3">
                    <div className="rounded-2xl rounded-tl-sm border border-card-border bg-card p-3 text-sm leading-relaxed text-ink shadow-sm">
                      <p className="whitespace-pre-line break-words">{telegramText}</p>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>

        <div className="mt-6 hidden items-center justify-between gap-3 border-t border-card-border pt-4 md:flex">
          <button
            type="button"
            onClick={() => goStep(step - 1)}
            disabled={step === 0}
            className="min-h-11 rounded-full border-2 border-card-border bg-card px-5 text-base font-bold text-ink transition-colors hover:border-brand-green-900 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Anterior
          </button>
          <span className="text-sm font-semibold text-ink-soft">
            Paso {step + 1} de {STEPS.length}
          </span>
          <button
            type="button"
            onClick={() => goStep(step + 1)}
            disabled={step === last}
            className="min-h-11 rounded-full bg-brand-green-900 px-5 text-base font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Siguiente
          </button>
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-[calc(var(--bottom-nav)+env(safe-area-inset-bottom))] z-30 border-t border-card-border bg-card/95 px-4 py-2 backdrop-blur md:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => goStep(step - 1)}
            disabled={step === 0}
            className="min-h-11 rounded-full border-2 border-card-border bg-card px-4 text-sm font-bold disabled:opacity-40"
          >
            Anterior
          </button>
          <span className="text-xs font-semibold text-ink-soft">
            {step + 1}/{STEPS.length}
          </span>
          <button
            type="button"
            onClick={() => goStep(step + 1)}
            disabled={step === last}
            className="min-h-11 rounded-full bg-brand-green-900 px-4 text-sm font-bold text-white disabled:opacity-40"
          >
            Siguiente
          </button>
        </div>
      </div>

      <section className="card mt-6 p-4 sm:p-6">
        <h2 className={heading}>¿Qué tan confiable es?</h2>
        <p className="mt-2 max-w-[65ch] text-base leading-relaxed text-ink-soft">
          Error típico de temperatura en validación (mientras más corta la barra, mejor).
        </p>
        <div className="mt-4 space-y-4">
          {[
            { label: "AgroKallpa", value: 1, className: "bg-semaforo-verde" },
            { label: "Referencia global", value: 2, className: "bg-semaforo-ambar" },
          ].map((bar) => (
            <div key={bar.label}>
              <div className="flex items-baseline justify-between text-base font-bold">
                <span>{bar.label}</span>
                <span>~{bar.value} °C</span>
              </div>
              <div
                className="mt-1 h-4 w-full overflow-hidden rounded-full bg-[#ece6d8]"
                role="img"
                aria-label={`${bar.label}: error típico de unos ${bar.value} grados`}
              >
                <div className={`h-full rounded-full ${bar.className}`} style={{ width: `${(bar.value / 3) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="card mt-6 p-4 sm:p-6">
        <h2 className={heading}>Código y modelo</h2>
        <p className="mt-2 text-base text-ink-soft">Todo es abierto: revisa cómo está hecho.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded-full border-2 border-brand-green-900 px-5 text-base font-bold text-brand-green-900 hover:bg-brand-lime-soft"
          >
            GitHub
            <span className="sr-only"> (se abre en una pestaña nueva)</span>
          </a>
          <a
            href={HF_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded-full border-2 border-brand-green-900 px-5 text-base font-bold text-brand-green-900 hover:bg-brand-lime-soft"
          >
            Hugging Face
            <span className="sr-only"> (se abre en una pestaña nueva)</span>
          </a>
        </div>
      </section>
    </main>
  );
}
