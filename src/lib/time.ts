/** Utilidades de zona horaria sin dependencias (Intl). */

function offsetMs(date: Date, tz: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const p = Object.fromEntries(dtf.formatToParts(date).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** "2026-12-14T00:00" en la zona `tz` → instante UTC. */
export function zonedLocalToUtc(local: string, tz: string): Date {
  const [d, t = "00:00"] = local.split("T");
  const [y, m, dd] = d.split("-").map(Number);
  const [hh, mi, ss = 0] = t.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, dd, hh, mi, ss);
  const off1 = offsetMs(new Date(guess), tz);
  let result = guess - off1;
  const off2 = offsetMs(new Date(result), tz);
  if (off2 !== off1) result = guess - off2;
  return new Date(result);
}

/** Instante → "YYYY-MM-DDTHH:mm" en la zona `tz` (para <input type="datetime-local">). */
export function utcToZonedLocal(date: Date, tz: string): string {
  const shifted = new Date(date.getTime() + offsetMs(date, tz));
  return shifted.toISOString().slice(0, 16);
}

export function formatDayLong(date: string, tz: string): string {
  const d = zonedLocalToUtc(`${date}T12:00`, tz);
  return new Intl.DateTimeFormat("es-ES", { timeZone: tz, weekday: "long", day: "numeric", month: "long" }).format(d);
}

export function formatDateTime(iso: string, tz: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: tz,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** Los 19 días: del 14 al 31 de diciembre de 2026 y el 1 de enero de 2027. */
export const CALENDAR_DATES: string[] = [
  ...Array.from({ length: 18 }, (_, i) => `2026-12-${String(14 + i).padStart(2, "0")}`),
  "2027-01-01",
];
export const SPECIAL_DATE = "2027-01-01";
