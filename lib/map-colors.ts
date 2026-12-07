export type MapVariable = "t_c" | "rh" | "wind_speed" | "tmin_night";

type Stop = { t: number; rgb: [number, number, number] };

/** Escalas continuas fijas (estilo Ventusky). */
const FIXED_RANGE: Record<MapVariable, { min: number; max: number }> = {
  t_c: { min: -6, max: 30 },
  tmin_night: { min: -6, max: 16 },
  rh: { min: 20, max: 100 },
  wind_speed: { min: 0, max: 12 },
};

const SCALES: Record<MapVariable, Stop[]> = {
  t_c: [
    { t: 0, rgb: [33, 102, 172] },
    { t: 0.2, rgb: [67, 180, 120] },
    { t: 0.4, rgb: [247, 220, 90] },
    { t: 0.6, rgb: [245, 140, 40] },
    { t: 0.8, rgb: [200, 40, 50] },
    { t: 1, rgb: [120, 30, 140] },
  ],
  tmin_night: [
    { t: 0, rgb: [33, 102, 172] },
    { t: 0.2, rgb: [67, 180, 120] },
    { t: 0.4, rgb: [247, 220, 90] },
    { t: 0.6, rgb: [245, 140, 40] },
    { t: 0.8, rgb: [200, 40, 50] },
    { t: 1, rgb: [120, 30, 140] },
  ],
  rh: [
    { t: 0, rgb: [246, 220, 150] },
    { t: 0.25, rgb: [120, 190, 100] },
    { t: 0.5, rgb: [100, 190, 220] },
    { t: 0.75, rgb: [40, 100, 190] },
    { t: 1, rgb: [100, 40, 140] },
  ],
  wind_speed: [
    { t: 0, rgb: [60, 120, 200] },
    { t: 0.33, rgb: [80, 180, 120] },
    { t: 0.66, rgb: [240, 200, 60] },
    { t: 1, rgb: [200, 40, 40] },
  ],
};

export const MAP_LABEL: Record<MapVariable, string> = {
  t_c: "Temperatura",
  rh: "Humedad",
  wind_speed: "Viento",
  tmin_night: "Frío de madrugada",
};

export const MAP_LEGEND_ENDS: Record<MapVariable, { top: string; bottom: string }> = {
  t_c: { top: "Calor", bottom: "Helada" },
  tmin_night: { top: "Calor", bottom: "Helada" },
  rh: { top: "Húmedo", bottom: "Seco" },
  wind_speed: { top: "Fuerte", bottom: "Calma" },
};

export const MAP_HELP_TERM: Record<MapVariable | "compare", "temperatura" | "humedad" | "viento" | "frio-madrugada" | "comparar"> = {
  t_c: "temperatura",
  rh: "humedad",
  wind_speed: "viento",
  tmin_night: "frio-madrugada",
  compare: "comparar",
};

/** Texto corto para la leyenda del mapa (sin burbujas ⓘ). */
export const MAP_BLURB: Record<MapVariable | "compare", string> = {
  t_c: "Qué tan caliente o frío estará el aire a la hora elegida.",
  rh: "Cuánta agua hay en el aire. Azul fuerte: muy húmedo.",
  wind_speed: "Qué tan fuerte sopla. Las líneas blancas muestran la dirección.",
  tmin_night: "La temperatura más baja de la próxima noche. Azul y morado: riesgo de helada.",
  compare: "Izquierda: pronóstico mundial. Derecha: el nuestro a 3 km. Mueve la barra.",
};

export const MAP_UNIT: Record<MapVariable, string> = {
  t_c: "°C",
  rh: "%",
  wind_speed: "m/s",
  tmin_night: "°C",
};

export function scaleRange(variable: MapVariable) {
  return FIXED_RANGE[variable];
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

export function legendValues(variable: MapVariable) {
  const { min, max } = FIXED_RANGE[variable];
  const n = 9;
  return Array.from({ length: n }, (_, i) => min + ((max - min) * i) / (n - 1));
}

export function formatMapValue(variable: MapVariable, value: number) {
  if (variable === "rh") return `${Math.round(value)}%`;
  if (variable === "wind_speed") return `${Math.round(value)} m/s`;
  return `${Math.round(value)}°`;
}
