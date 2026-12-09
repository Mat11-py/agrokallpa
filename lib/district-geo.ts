import { DISTRICTS, type District } from "@/lib/districts";

/** Dominio WRF (~3 km): lat −10.264…−8.403, lon −78.033…−77.104; 70×35. */
export const DOMAIN = {
  latMin: -10.2642,
  latMax: -8.4031,
  lonMin: -78.033,
  lonMax: -77.1036,
  rows: 70,
  cols: 35,
} as const;

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function nearestDistrict(lat: number, lon: number): { district: District; km: number } {
  let best = DISTRICTS[0]!;
  let bestKm = Infinity;
  for (const d of DISTRICTS) {
    const km = haversineKm(lat, lon, d.lat, d.lon);
    if (km < bestKm) {
      bestKm = km;
      best = d;
    }
  }
  return { district: best, km: bestKm };
}

export function inDomain(lat: number, lon: number) {
  return (
    lat >= DOMAIN.latMin &&
    lat <= DOMAIN.latMax &&
    lon >= DOMAIN.lonMin &&
    lon <= DOMAIN.lonMax
  );
}

/** Índices de celda (row sur→norte, col oeste→este), centros de grilla. */
export function latLonToCell(lat: number, lon: number) {
  const rowF = ((lat - DOMAIN.latMin) / (DOMAIN.latMax - DOMAIN.latMin)) * (DOMAIN.rows - 1);
  const colF = ((lon - DOMAIN.lonMin) / (DOMAIN.lonMax - DOMAIN.lonMin)) * (DOMAIN.cols - 1);
  const row = Math.max(0, Math.min(DOMAIN.rows - 1, Math.round(rowF)));
  const col = Math.max(0, Math.min(DOMAIN.cols - 1, Math.round(colF)));
  return { row, col };
}

export function cellCenter(row: number, col: number) {
  const lat = DOMAIN.latMin + (row / (DOMAIN.rows - 1)) * (DOMAIN.latMax - DOMAIN.latMin);
  const lon = DOMAIN.lonMin + (col / (DOMAIN.cols - 1)) * (DOMAIN.lonMax - DOMAIN.lonMin);
  return { lat, lon };
}

export function cellPolygon(row: number, col: number): [number, number][] {
  const dLat = (DOMAIN.latMax - DOMAIN.latMin) / (DOMAIN.rows - 1);
  const dLon = (DOMAIN.lonMax - DOMAIN.lonMin) / (DOMAIN.cols - 1);
  const { lat, lon } = cellCenter(row, col);
  const halfLat = dLat / 2;
  const halfLon = dLon / 2;
  return [
    [lon - halfLon, lat - halfLat],
    [lon + halfLon, lat - halfLat],
    [lon + halfLon, lat + halfLat],
    [lon - halfLon, lat + halfLat],
    [lon - halfLon, lat - halfLat],
  ];
}

const BY_CELL = new Map(DISTRICTS.map((d) => [`${d.row},${d.col}`, d]));

export function districtAtCell(row: number, col: number): District | null {
  return BY_CELL.get(`${row},${col}`) ?? null;
}

export function formatKm(km: number) {
  const nbsp = "\u00a0";
  if (km < 1) return `${Math.round(km * 1000)}${nbsp}m`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)}${nbsp}km`;
}
