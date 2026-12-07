const PERU_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

export function toPeruParts(iso: string) {
  const utc = new Date(iso);
  const peru = new Date(utc.getTime() - PERU_OFFSET_MS);
  return {
    day: DAYS[peru.getUTCDay()],
    date: peru.getUTCDate(),
    month: peru.getUTCMonth() + 1,
    hour: peru.getUTCHours(),
    minute: peru.getUTCMinutes(),
    isoDate: `${peru.getUTCFullYear()}-${String(peru.getUTCMonth() + 1).padStart(2, "0")}-${String(peru.getUTCDate()).padStart(2, "0")}`,
  };
}

export function formatHourPe(iso: string) {
  const parts = toPeruParts(iso);
  return `${String(parts.hour).padStart(2, "0")}:00`;
}

export function formatUpdated(createdAt: string, gfsCycleUtc: string | null) {
  const parts = toPeruParts(createdAt);
  const hh = String(parts.hour).padStart(2, "0");
  const mm = String(parts.minute).padStart(2, "0");
  let gfs = "";
  if (gfsCycleUtc) {
    const cycle = new Date(gfsCycleUtc);
    gfs = ` · GFS ${String(cycle.getUTCHours()).padStart(2, "0")}Z`;
  }
  return `Actualizado: ${parts.day} ${hh}:${mm}${gfs}`;
}

export function peruHour(iso: string) {
  return toPeruParts(iso).hour;
}

const NIGHT = new Set([0, 1, 2, 3, 4, 5, 6, 7]);

export function isNightPe(iso: string) {
  return NIGHT.has(peruHour(iso));
}

export function inNextHours(iso: string, startIso: string, hours: number) {
  const t = new Date(iso).getTime();
  const start = new Date(startIso).getTime();
  return t >= start && t < start + hours * 60 * 60 * 1000;
}
