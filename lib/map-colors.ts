export type MapVariable = "t_c" | "rh" | "wind_speed" | "tmin_night";

type Stop = { t: number; rgb: [number, number, number] };

const SCALES: Record<MapVariable, Stop[]> = {
  t_c: [
    { t: 0, rgb: [33, 102, 172] },
    { t: 0.5, rgb: [247, 240, 160] },
    { t: 1, rgb: [178, 24, 43] },
  ],
  rh: [
    { t: 0, rgb: [246, 232, 195] },
    { t: 1, rgb: [8, 81, 156] },
  ],
  wind_speed: [
    { t: 0, rgb: [27, 120, 55] },
    { t: 1, rgb: [118, 42, 131] },
  ],
  tmin_night: [
    { t: 0, rgb: [33, 102, 172] },
    { t: 0.5, rgb: [247, 240, 160] },
    { t: 1, rgb: [178, 24, 43] },
  ],
};

export const MAP_LABEL: Record<MapVariable, string> = {
  t_c: "Temperatura (°C)",
  rh: "Humedad (%)",
  wind_speed: "Viento (m/s)",
  tmin_night: "Mínima nocturna (°C)",
};

export function scaleRange(variable: MapVariable, values: Float32Array) {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (!Number.isFinite(v)) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (!Number.isFinite(min) || !Number.isFinite(max) || min === max) {
    return { min: 0, max: 1 };
  }
  if (variable === "rh") return { min: Math.min(min, 40), max: Math.max(max, 100) };
  if (variable === "wind_speed") return { min: 0, max: Math.max(max, 6) };
  return { min, max };
}

export function colorFor(variable: MapVariable, value: number, min: number, max: number): [number, number, number] {
  const t = Math.min(1, Math.max(0, (value - min) / (max - min || 1)));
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
