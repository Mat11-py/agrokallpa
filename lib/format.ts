const TEMP = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 0 });
const TEMP_1 = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 1 });
/** Metros sin separador de miles: "2871". */
const METERS = new Intl.NumberFormat("es-PE", { useGrouping: false, maximumFractionDigits: 0 });
/** Decimales de mm con punto: "0.7". */
const MM_1 = new Intl.NumberFormat("en-US", { useGrouping: false, maximumFractionDigits: 1, minimumFractionDigits: 1 });
const HOUR = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

/** Espacio no separable entre cifra y unidad. */
export const NBSP = "\u00a0";

export function withUnit(value: string | number, unit: string) {
  return `${value}${NBSP}${unit}`;
}

export function formatTempC(value: number, decimals = 0) {
  const n = (decimals === 0 ? TEMP.format(Math.round(value)) : TEMP_1.format(value)).replace(/-/g, "\u2212");
  return withUnit(n, "°C");
}

export function formatInt(value: number) {
  return TEMP.format(Math.round(value));
}

export function formatPercent(value: number) {
  return withUnit(formatInt(value), "%");
}

export function formatMeters(value: number) {
  return withUnit(METERS.format(Math.round(value)), "m");
}

export function formatMm(value: number, decimals = 0) {
  const n =
    decimals === 0
      ? METERS.format(Math.round(value))
      : MM_1.format(value).replace(/-/g, "\u2212");
  return withUnit(n, "mm");
}

export function formatHourAmPm(isoOrHhMm: string) {
  let raw: string;
  if (/^\d{1,2}:\d{2}$/.test(isoOrHhMm)) {
    const [h, m] = isoOrHhMm.split(":").map(Number);
    const d = new Date(Date.UTC(2020, 0, 1, h + 5, m));
    raw = HOUR.format(d);
  } else {
    raw = HOUR.format(new Date(isoOrHhMm));
  }
  // Normaliza espacios (incl. NBSP de es-PE). Sin punto final: evita "a. m.." en frases.
  let out = raw
    .toLowerCase()
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ")
    .replace(":00", "")
    .trim();
  out = out.replace(/\.+$/, "");
  if (/\ba\.\s*m$/i.test(out) || /\bp\.\s*m$/i.test(out)) {
    out = out.replace(/\s*m$/i, `${NBSP}m.`);
  }
  // "6 a. m." → espacio fino no separable antes de a./p.
  out = out.replace(/(\d)\s+(a\.|p\.)/i, `$1${NBSP}$2`);
  return out;
}

/** Probabilidad de lluvia 0–100 (Open-Meteo ya viene en %). null/invalid → null. */
export function rainPercentOrNull(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  return Math.round(Math.min(100, Math.max(0, value)));
}

/** Probabilidad 0–100; sin dato → 0 (para umbrales / máximos). */
export function rainPercent(value: number | null | undefined) {
  return rainPercentOrNull(value) ?? 0;
}

/** Horas enteras desde la última corrida ok. */
export function hoursSinceUpdate(createdAt: string, nowMs: number) {
  const created = Date.parse(createdAt);
  if (!Number.isFinite(created)) return 0;
  return Math.max(0, Math.floor((nowMs - created) / 3_600_000));
}

/** Cabecera: "Actualizado hace X h". */
export function formatUpdatedFarmer(createdAt: string, nowMs: number) {
  const h = hoursSinceUpdate(createdAt, nowMs);
  return h < 1 ? `Actualizado hace menos de${NBSP}1${NBSP}h` : `Actualizado hace ${h}${NBSP}h`;
}

/** Cabecera móvil compacta: "Hace < 1 h". */
export function formatUpdatedShort(createdAt: string, nowMs: number) {
  const h = hoursSinceUpdate(createdAt, nowMs);
  return h < 1 ? `Hace <${NBSP}1${NBSP}h` : `Hace ${h}${NBSP}h`;
}

/** "1 hora" / "2 horas". */
export function formatHoursEs(n: number) {
  const v = Math.max(0, Math.round(n));
  return v === 1 ? `1${NBSP}hora` : `${TEMP.format(v)}${NBSP}horas`;
}

/** "1 hora seguida" / "6 horas seguidas". */
export function formatHoursSeguidas(n: number) {
  const v = Math.max(0, Math.round(n));
  return v === 1 ? `1${NBSP}hora seguida` : `${TEMP.format(v)}${NBSP}horas seguidas`;
}

/** Artículo para horas: "la 1 a. m." / "las 7 a. m.". */
export function hourArticle(isoOrHhMm: string): "la" | "las" {
  const label = formatHourAmPm(isoOrHhMm).replace(NBSP, " ");
  return /^1(\D|$)/.test(label.trim()) ? "la" : "las";
}

/** "hasta la 1 a. m." / "hasta las 3 p. m.". */
export function hastaHour(isoOrHhMm: string) {
  return `hasta ${hourArticle(isoOrHhMm)} ${formatHourAmPm(isoOrHhMm)}`;
}

/**
 * Rótulo del primer día según hora Perú:
 * 05:00–17:59 → "Hoy y esta noche"; 18:00–04:59 → "Esta noche".
 */
export function firstDayLabel(nowMs = Date.now()): "Hoy y esta noche" | "Esta noche" {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Lima",
      hour: "numeric",
      hourCycle: "h23",
    }).formatToParts(new Date(nowMs)).find((p) => p.type === "hour")?.value ?? "12",
  );
  return hour >= 5 && hour < 18 ? "Hoy y esta noche" : "Esta noche";
}

/** Datos con más de 7 h: mostrar aviso discreto. */
export function isStaleUpdate(createdAt: string, nowMs: number) {
  const created = Date.parse(createdAt);
  if (!Number.isFinite(created)) return false;
  return nowMs - created > 7 * 3_600_000;
}

export function dayKeyPe(iso: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function capitalizePe(s: string) {
  if (!s) return s;
  return s.charAt(0).toLocaleUpperCase("es-PE") + s.slice(1);
}

/** Nombre del día en español Perú (p. ej. "Viernes"). */
export function weekdayLongPe(iso: string) {
  return capitalizePe(
    new Intl.DateTimeFormat("es-PE", {
      timeZone: "America/Lima",
      weekday: "long",
    }).format(new Date(iso)),
  );
}

export function dayLabelPe(iso: string, nowIso?: string) {
  const key = dayKeyPe(iso);
  const nowKey = dayKeyPe(nowIso ?? new Date().toISOString());
  const tomorrow = new Date((nowIso ? new Date(nowIso) : new Date()).getTime() + 24 * 3600 * 1000);
  const tomorrowKey = dayKeyPe(tomorrow.toISOString());
  if (key === nowKey) return "Hoy";
  if (key === tomorrowKey) return "Mañana";
  return weekdayLongPe(iso);
}
