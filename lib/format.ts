const TEMP = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 0 });
const TEMP_1 = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 1 });
const HOUR = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const UPDATED = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const WEEKDAY = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  weekday: "short",
});

export function formatTempC(value: number, decimals = 0) {
  const n = decimals === 0 ? TEMP.format(Math.round(value)) : TEMP_1.format(value);
  return `${n} °C`;
}

export function formatInt(value: number) {
  return TEMP.format(Math.round(value));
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
    out = out.replace(/\s*m$/i, " m.");
  }
  return out;
}

/** Probabilidad de lluvia 0–100 (Open-Meteo ya viene en %). */
export function rainPercent(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return 0;
  return Math.round(Math.min(100, Math.max(0, value)));
}

export function formatUpdatedFarmer(createdAt: string) {
  const when = UPDATED.format(new Date(createdAt)).toLowerCase().replace(/\s+/g, " ");
  const today = new Date();
  const created = new Date(createdAt);
  const sameDay =
    WEEKDAY.format(today) === WEEKDAY.format(created) &&
    Math.abs(today.getTime() - created.getTime()) < 36 * 3600 * 1000;
  return sameDay ? `Actualizado hoy, ${when}` : `Actualizado ${WEEKDAY.format(created)}, ${when}`;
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
