import { addDays, dateInTz, APP_TZ } from "../dates";

export type IcalEvent = {
  uid: string;
  start: string; // AAAA-MM-JJ
  end: string; // AAAA-MM-JJ (exclu)
  summary: string;
  description: string;
};

export class IcalParseError extends Error {}

/** Déplie les lignes repliées (RFC 5545 §3.1). */
function unfold(text: string): string[] {
  return text
    .replace(/^\uFEFF/, "")
    .replace(/\r?\n[ \t]/g, "")
    .split(/\r?\n/)
    .filter((l) => l.length > 0);
}

function unescapeText(v: string): string {
  return v.replace(/\\(.)/g, (_, c: string) => (c === "n" || c === "N" ? "\n" : c));
}

type Prop = { name: string; params: Record<string, string>; value: string };

function parseLine(line: string): Prop | null {
  let inQuotes = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQuotes = !inQuotes;
    else if (c === ":" && !inQuotes) {
      colon = i;
      break;
    }
  }
  if (colon < 0) return null;
  const head = line.slice(0, colon);
  const value = line.slice(colon + 1);
  const [name, ...paramParts] = head.split(";");
  const params: Record<string, string> = {};
  for (const p of paramParts) {
    const eq = p.indexOf("=");
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, "");
  }
  return { name: name.toUpperCase(), params, value };
}

/** Convertit une valeur DATE ou DATE-TIME iCal en date "AAAA-MM-JJ". */
export function icalDateToISO(value: string, tz: string = APP_TZ): string | null {
  const m = value.trim().match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const [, y, mo, d, hh, mi, ss, z] = m;
  if (hh !== undefined && z) {
    // Heure UTC : on la ramène au jour local du logement.
    const date = new Date(Date.UTC(+y, +mo - 1, +d, +hh, +mi, +(ss ?? 0)));
    return dateInTz(date, tz);
  }
  return `${y}-${mo}-${d}`;
}

function simpleHash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export function parseIcal(text: string, tz: string = APP_TZ): IcalEvent[] {
  if (!/BEGIN:VCALENDAR/i.test(text)) {
    throw new IcalParseError("Le contenu reçu n'est pas un calendrier iCal (BEGIN:VCALENDAR absent).");
  }
  const events: IcalEvent[] = [];
  let current: Prop[] | null = null;
  let depth = 0; // pour ignorer les VALARM imbriqués

  for (const line of unfold(text)) {
    const upper = line.toUpperCase();
    if (upper === "BEGIN:VEVENT") {
      current = [];
      depth = 0;
      continue;
    }
    if (!current) continue;
    if (upper.startsWith("BEGIN:")) {
      depth++;
      continue;
    }
    if (upper.startsWith("END:") && depth > 0) {
      depth--;
      continue;
    }
    if (upper === "END:VEVENT") {
      const ev = buildEvent(current, tz);
      if (ev) events.push(ev);
      current = null;
      continue;
    }
    if (depth > 0) continue;
    const p = parseLine(line);
    if (p) current.push(p);
  }
  return events;
}

function buildEvent(props: Prop[], tz: string): IcalEvent | null {
  const get = (n: string) => props.find((p) => p.name === n);
  const status = get("STATUS")?.value.trim().toUpperCase();
  if (status === "CANCELLED") return null;

  const dtstart = get("DTSTART");
  if (!dtstart) return null;
  const start = icalDateToISO(dtstart.value, tz);
  if (!start) return null;

  const dtend = get("DTEND");
  let end = dtend ? icalDateToISO(dtend.value, tz) : null;
  if (!end) {
    const dur = get("DURATION")?.value.match(/^P(?:(\d+)W)?(?:(\d+)D)?/);
    const days = dur ? (+(dur[1] ?? 0)) * 7 + +(dur[2] ?? 0) : 1;
    end = addDays(start, Math.max(1, days));
  }
  if (end <= start) end = addDays(start, 1);

  const summary = unescapeText(get("SUMMARY")?.value ?? "").trim();
  const description = unescapeText(get("DESCRIPTION")?.value ?? "").trim();
  const uid = get("UID")?.value.trim() || `sans-uid-${simpleHash(`${start}|${end}|${summary}`)}`;
  return { uid, start, end, summary, description };
}
