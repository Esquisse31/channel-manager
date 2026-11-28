// Toutes les dates de séjour sont stockées en texte "AAAA-MM-JJ" : aucun problème de fuseau horaire.
export const APP_TZ = process.env.TZ || "Europe/Paris";

export function todayISO(tz: string = APP_TZ, now: Date = new Date()): string {
  return dateInTz(now, tz);
}

export function dateInTz(d: Date, tz: string = APP_TZ): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function toUTC(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUTC(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function isISODate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && fromUTC(toUTC(s)) === s;
}

export function addDays(iso: string, n: number): string {
  const d = toUTC(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUTC(d);
}

export function diffDays(from: string, to: string): number {
  return Math.round((toUTC(to).getTime() - toUTC(from).getTime()) / 86400000);
}

export function maxDate(a: string, b: string) {
  return a > b ? a : b;
}
export function minDate(a: string, b: string) {
  return a < b ? a : b;
}

/** Nombre de nuits de [start, end) comprises dans [from, to). */
export function nightsInRange(start: string, end: string, from: string, to: string): number {
  const s = maxDate(start, from);
  const e = minDate(end, to);
  return Math.max(0, diffDays(s, e));
}

export function monthStart(iso: string): string {
  return iso.slice(0, 7) + "-01";
}

export function addMonths(iso: string, n: number): string {
  const d = toUTC(monthStart(iso));
  d.setUTCMonth(d.getUTCMonth() + n);
  return fromUTC(d);
}

/** Jour de la semaine, lundi = 0 … dimanche = 6. */
export function weekdayMon0(iso: string): number {
  return (toUTC(iso).getUTCDay() + 6) % 7;
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(opts: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify(opts);
  if (!fmtCache.has(key)) fmtCache.set(key, new Intl.DateTimeFormat("fr-FR", { ...opts, timeZone: "UTC" }));
  return fmtCache.get(key)!;
}

export function formatDateFR(iso: string, withYear = true): string {
  return fmt({ weekday: "short", day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) }).format(toUTC(iso));
}

export function formatShortFR(iso: string): string {
  return fmt({ day: "2-digit", month: "2-digit", year: "numeric" }).format(toUTC(iso));
}

export function formatMonthFR(iso: string): string {
  const s = fmt({ month: "long", year: "numeric" }).format(toUTC(iso));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatDateTimeFR(d: Date | null | undefined): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: APP_TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}
