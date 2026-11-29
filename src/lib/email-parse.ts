// Lecture des e-mails de confirmation envoyés par Airbnb (et Booking, à compléter).
// On n'extrait que les informations utiles : rien n'est conservé de l'e-mail complet.

export type ParsedReservationEmail = {
  platform: "AIRBNB" | "BOOKING";
  kind: "CONFIRMED" | "CANCELLED";
  code: string | null; // code de confirmation (ex. HMPZ3JBBH8)
  guestName: string;
  startDate: string | null; // AAAA-MM-JJ
  endDate: string | null;
  guests: number | null;
  amount: number | null; // montant brut pour l'hôte (nuits + ménage), hors taxes
  commission: number | null; // frais de service de la plateforme
  net: number | null; // ce que l'hôte touche
  link?: string | null; // lien vers la réservation sur la plateforme
};

const MONTHS: Record<string, number> = {
  janv: 1, jan: 1, janvier: 1, févr: 2, fevr: 2, fév: 2, fev: 2, février: 2, fevrier: 2, mars: 3, avr: 4, avril: 4,
  mai: 5, juin: 6, juil: 7, juillet: 7, août: 8, aout: 8, sept: 9, septembre: 9, oct: 10, octobre: 10,
  nov: 11, novembre: 11, déc: 12, dec: 12, décembre: 12, decembre: 12,
};

/** "1 234,56 €" ou "-31,62 €" → nombre. */
export function parseEuro(s: string): number | null {
  const m = s.replace(/ | /g, " ").match(/(-?)\s*(\d{1,3}(?:[ .]\d{3})*|\d+)(?:,(\d{1,2}))?\s*€/);
  if (!m) return null;
  const n = Number(m[2].replace(/[ .]/g, "") + "." + (m[3] ?? "0"));
  return m[1] ? -n : n;
}

/** "ven. 27 nov." (sans année) → date la plus proche de la date de l'e-mail. */
export function frenchDayMonth(text: string, reference: Date): string | null {
  const m = text.toLowerCase().match(/(\d{1,2})\s+([a-zéû]+)\.?(?:\s+(\d{4}))?/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = MONTHS[m[2].replace(/\.$/, "")];
  if (!month || day < 1 || day > 31) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (m[3]) return `${m[3]}-${pad(month)}-${pad(day)}`;
  // Sans année : on prend l'année qui place la date au plus près de la réception (−2 mois / +13 mois).
  const refYear = reference.getUTCFullYear();
  let best: string | null = null;
  let bestScore = Infinity;
  for (const y of [refYear - 1, refYear, refYear + 1]) {
    const t = Date.UTC(y, month - 1, day);
    const diffDays = (t - reference.getTime()) / 86400000;
    const score = diffDays < -60 ? Infinity : Math.abs(diffDays);
    if (score < bestScore) {
      bestScore = score;
      best = `${y}-${pad(month)}-${pad(day)}`;
    }
  }
  return best;
}

function lines(body: string): string[] {
  return body
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.replace(/ | /g, " ").trim())
    .filter(Boolean);
}

/** Valeur qui suit une ligne d'intitulé (ex. "Arrivée" → "ven. 27 nov."). */
function after(ls: string[], label: RegExp, offset = 1): string | null {
  const i = ls.findIndex((l) => label.test(l));
  return i >= 0 && ls[i + offset] ? ls[i + offset] : null;
}

export function parseAirbnbEmail(subject: string, body: string, receivedAt: Date): ParsedReservationEmail | null {
  const s = subject.replace(/\s+/g, " ").trim();
  const cancelled = /annul/i.test(s);
  const confirmed = /réservation confirmée|reservation confirmed|nouvelle réservation confirmée/i.test(s);
  if (!cancelled && !confirmed) return null;

  const ls = lines(body);
  const code = (body.match(/\b(HM[A-Z0-9]{8})\b/) || [])[1] ?? null;

  // Nom : "Réservation confirmée : Prénom Nom arrive le 27 nov."
  let guestName = (s.match(/:\s*(.+?)\s+arrive/i) || [])[1] ?? "";
  if (!guestName) guestName = (s.match(/:\s*(.+?)\s*$/) || [])[1] ?? "";

  // Dates : on cherche les "ven. 27 nov." qui suivent l'intitulé "Arrivée", quelle que soit la mise en page
  // (Gmail peut les mettre sur des lignes différentes, ou côte à côte).
  const DATE_RE = /(?:lun|mar|mer|jeu|ven|sam|dim)[a-z]*\.?\s+\d{1,2}\s+[a-zéû]+\.?(?:\s+\d{4})?/gi;
  const flat = ls.join("\n");
  const arrIdx = flat.search(/arrivée|check-in/i);
  const datesAfter = arrIdx >= 0 ? flat.slice(arrIdx).match(DATE_RE) ?? [] : [];
  let startDate = datesAfter[0] ? frenchDayMonth(datesAfter[0], receivedAt) : null;
  let endDate = datesAfter[1] ? frenchDayMonth(datesAfter[1], receivedAt) : null;
  // Secours : date d'arrivée dans le titre ("arrive le 27 nov.") + nombre de nuits ("x 2 nuits").
  if (!startDate) {
    const subj = s.match(/arrive le\s+(\d{1,2}\s+[a-zéû]+\.?(?:\s+\d{4})?)/i);
    if (subj) startDate = frenchDayMonth(subj[1], receivedAt);
  }
  if (startDate && !endDate) {
    const nights = body.match(/x\s*(\d+)\s*nuits?/i) ?? body.match(/pour\s+(\d+)\s*nuits?/i);
    if (nights) {
      const d = new Date(startDate + "T00:00:00Z");
      d.setUTCDate(d.getUTCDate() + Number(nights[1]));
      endDate = d.toISOString().slice(0, 10);
    }
  }
  if (startDate && endDate && endDate <= startDate) {
    // départ en début d'année suivante
    endDate = `${Number(endDate.slice(0, 4)) + 1}${endDate.slice(4)}`;
  }

  const guestsLine = after(ls, /^voyageurs$/i) ?? (flat.match(/\d+\s*adultes?[^\n]*/i) || [""])[0];
  const guestNums = [...guestsLine.matchAll(/(\d+)\s*(adulte|enfant|bébé|voyageur)/gi)]
    .filter((g) => !/bébé/i.test(g[2]))
    .map((g) => Number(g[1]));
  const guests = guestNums.length ? guestNums.reduce((a, b) => a + b, 0) : null;

  // Partie "Versement de l'hôte" : nuits + ménage, frais de service hôte, "Vous gagnez".
  const hostStart = ls.findIndex((l) => /versement de l.hôte|host payout/i.test(l));
  let amount: number | null = null;
  let commission: number | null = null;
  let net: number | null = null;
  if (hostStart >= 0) {
    const part = ls.slice(hostStart + 1);
    let gross = 0;
    let found = false;
    for (let i = 0; i < part.length; i++) {
      const l = part[i];
      if (/vous gagnez|you earn|total \(eur\)/i.test(l)) {
        net = parseEuro(part[i + 1] ?? "") ?? parseEuro(l);
        break;
      }
      const v = parseEuro(l);
      if (v == null) continue;
      const label = part[i - 1] ?? "";
      if (/frais de service|service fee|commission/i.test(label) || v < 0) commission = Math.abs(v);
      else {
        gross += v;
        found = true;
      }
    }
    if (found) amount = Math.round(gross * 100) / 100;
    if (amount == null && net != null && commission != null) amount = Math.round((net + commission) * 100) / 100;
    if (commission == null && amount != null && net != null) commission = Math.round((amount - net) * 100) / 100;
  }

  return { platform: "AIRBNB", kind: cancelled ? "CANCELLED" : "CONFIRMED", code, guestName, startDate, endDate, guests, amount, commission, net };
}

/**
 * Booking n'envoie dans ses e-mails que le numéro de réservation et la date d'arrivée
 * (ex. « Nouvelle réservation de dernière minute (6596055036, samedi 8 novembre 2025) »).
 */
export function parseBookingEmail(subject: string, body: string): ParsedReservationEmail | null {
  const s = subject.replace(/\s+/g, " ");
  const cancelled = /annul/i.test(s);
  if (!cancelled && !/réservation|reservation/i.test(s)) return null;
  const m = s.match(/\((\d{6,}),\s*[a-zéû]+\.?\s+(\d{1,2})\s+([a-zéû]+)\.?\s+(\d{4})\)/i);
  if (!m) return null;
  const month = MONTHS[m[3].toLowerCase()];
  if (!month) return null;
  const startDate = `${m[4]}-${String(month).padStart(2, "0")}-${String(Number(m[2])).padStart(2, "0")}`;
  const link = (body.match(/https:\/\/admin\.booking\.com\/hotel\/hoteladmin\/extranet_ng\/manage\/booking\.html\?\S+/) || [])[0] ?? null;
  return {
    platform: "BOOKING",
    kind: cancelled ? "CANCELLED" : "CONFIRMED",
    code: m[1],
    guestName: "",
    startDate,
    endDate: null,
    guests: null,
    amount: null,
    commission: null,
    net: null,
    link,
  };
}

export function parseReservationEmail(from: string, subject: string, body: string, receivedAt: Date): ParsedReservationEmail | null {
  if (/airbnb/i.test(from)) return parseAirbnbEmail(subject, body, receivedAt);
  if (/booking\.com/i.test(from)) return parseBookingEmail(subject, body);
  return null;
}
