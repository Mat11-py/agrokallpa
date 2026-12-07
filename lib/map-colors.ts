export type MapVariable = "t_c" | "rh" | "wind_speed" | "tmin_night";

type Stop = { t: number; rgb: [number, number, number] };

/** Escalas fijas para las 72 h (documento de diseño). */
const FIXED_RANGE: Record<MapVariable, { min: number; max: number; step: number }> = {
  t_c: { min: -6, max: 28, step: 2 },
  tmin_night: { min: -6, max: 14, step: 2 },
  rh: { min: 20, max: 100, step: 10 },
  wind_speed: { min: 0, max: 12, step: 2 },
};

const SCALES: Record<MapVariable, Stop[]> = {
  t_c: [
    { t: 0, rgb: [33, 102, 172] },
    { t: 0.25, rgb: [67, 180, 170] },
    { t: 0.5, rgb: [247, 220, 90] },
    { t: 0.75, rgb: [245, 140, 40] },
    { t: 1, rgb: [178, 24, 43] },
  ],
  tmin_night: [
    { t: 0, rgb: [88, 28, 135] },
    { t: 0.33, rgb: [33, 102, 172] },
    { t: 0.66, rgb: [125, 200, 230] },
    { t: 1, rgb: [250, 250, 250] },
  ],
  rh: [
    { t: 0, rgb: [246, 232, 195] },
    { t: 0.5, rgb: [120, 198, 230] },
    { t: 1, rgb: [8, 81, 156] },
  ],
  wind_speed: [
    { t: 0, rgb: [180, 230, 160] },
    { t: 0.5, rgb: [60, 150, 140] },
    { t: 1, rgb: [118, 42, 131] },
  ],
};

export const MAP_LABEL: Record<MapVariable, string> = {
  t_c: "Temperatura (°C)",
  rh: "Humedad (%)",
  wind_speed: "Viento (m/s)",
  tmin_night: "Mínima nocturna (°C)",
};

export function scaleRange(variable: MapVariable, _values?: Float32Array) {
  const fixed = FIXED_RANGE[variable];
  return { min: fixed.min, max: fixed.max, step: fixed.step };
}

export function colorFor(variable: MapVariable, value: number, min: number, max: number): [number, number, number] {
  const step = FIXED_RANGE[variable].step;
  const snapped = Math.round(value / step) * step;
  const t = Math.min(1, Math.max(0, (snapped - min) / (max - min || 1)));
  const stops = SCALES[variable];
  let i = 1;
  while (i < stops.length - 1 && t > stops[i].t) i += 1;
  const a = stops[i - 1];
  const b = stops[i];
  const u = (t - a.t) / (b.t - a.t || 1);
  return [
    Math.round(a.rgb[0] + (b.rgb[0] - a.rgb[0]) * u),
    Math.round(a.rgb[1] + (b.rgb[1] - a.rgb[1]) * u),
    Math.round(a.rgb[2] + (b.rgb[2] - a.rgb[2]) * u),
  ];
}

export function legendStops(variable: MapVariable) {
  return SCALES[variable];
}

export function formatMapValue(variable: MapVariable, value: number) {
  if (variable === "rh") return `${Math.round(value)}%`;
  if (variable === "wind_speed") return `${Math.round(value)} m/s`;
  return `${Math.round(value)}°`;
}
