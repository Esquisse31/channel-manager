// Prix conseillés pour les nuits libres. Règles simples, explicables, toujours bornées
// entre le prix plancher et le prix maximum.
import { addDays, diffDays, weekdayMon0 } from "./dates";

export type PriceEvent = { start: string; end: string; pct: number; label: string };

export type PricingSettings = {
  basePrice: number;
  minPrice: number;
  maxPrice: number;
  weekendPct: number; // nuits du vendredi et du samedi
  monthPcts: number[]; // 12 valeurs, janvier → décembre
  lastMinuteDays: number;
  lastMinutePct: number; // baisse maximale le jour même
  orphanPct: number; // "trou" de 1-2 nuits entre deux séjours
  targetOccupancy: number; // %
  events: PriceEvent[]; // [start, end) en dates de nuit
};

export type NightPrice = {
  date: string;
  price: number;
  reasons: string[];
  orphan: boolean;
  atFloor: boolean;
  atCeiling: boolean;
};

const MONTH_NAMES = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const fmtPct = (p: number) => `${p > 0 ? "+" : "−"}${Math.abs(Math.round(p))} %`;

export function parseMonthPcts(json: string): number[] {
  try {
    const a = JSON.parse(json);
    if (Array.isArray(a) && a.length === 12 && a.every((n) => typeof n === "number")) return a;
  } catch {}
  return Array(12).fill(0);
}

export function parseEvents(json: string): PriceEvent[] {
  try {
    const a = JSON.parse(json);
    if (Array.isArray(a)) {
      return a.filter((e) => e && typeof e.start === "string" && typeof e.end === "string" && typeof e.pct === "number" && e.end > e.start);
    }
  } catch {}
  return [];
}

/**
 * @param occupied  ensemble des nuits déjà occupées (AAAA-MM-JJ) de CE logement
 * @param from      première nuit à calculer
 * @param days      nombre de nuits
 */
export function suggestPrices(s: PricingSettings, occupied: Set<string>, today: string, from: string, days: number): Map<string, NightPrice> {
  const out = new Map<string, NightPrice>();
  const isFree = (d: string) => !occupied.has(d);

  // Taux d'occupation par mois, compté à partir d'aujourd'hui (pour le "rythme" de remplissage).
  const monthOcc = new Map<string, { booked: number; total: number }>();
  const horizonEnd = addDays(from, days + 31);
  for (let d = today; d < horizonEnd; d = addDays(d, 1)) {
    const k = d.slice(0, 7);
    const m = monthOcc.get(k) ?? { booked: 0, total: 0 };
    m.total++;
    if (!isFree(d)) m.booked++;
    monthOcc.set(k, m);
  }

  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    if (d < today || !isFree(d)) continue;
    const reasons: string[] = [];
    let price = s.basePrice;

    const month = Number(d.slice(5, 7)) - 1;
    const mp = s.monthPcts[month] ?? 0;
    if (mp) {
      price *= 1 + mp / 100;
      reasons.push(`${MONTH_NAMES[month]} ${fmtPct(mp)}`);
    }

    const wd = weekdayMon0(d);
    if ((wd === 4 || wd === 5) && s.weekendPct) {
      price *= 1 + s.weekendPct / 100;
      reasons.push(`Week-end ${fmtPct(s.weekendPct)}`);
    }

    const ev = s.events.filter((e) => d >= e.start && d < e.end).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))[0];
    if (ev) {
      price *= 1 + ev.pct / 100;
      reasons.push(`${ev.label || "Événement"} ${fmtPct(ev.pct)}`);
    }

    // Rythme : mois déjà bien rempli → on monte un peu ; mois proche et vide → on baisse un peu.
    const occ = monthOcc.get(d.slice(0, 7));
    const ahead = diffDays(today, d);
    if (occ && occ.total >= 7) {
      const rate = (occ.booked / occ.total) * 100;
      if (rate >= s.targetOccupancy) {
        price *= 1.05;
        reasons.push(`Mois déjà rempli à ${Math.round(rate)} % +5 %`);
      } else if (ahead <= 30 && rate < s.targetOccupancy / 2) {
        price *= 0.95;
        reasons.push(`Mois peu rempli (${Math.round(rate)} %) −5 %`);
      }
    }

    // Dernière minute : baisse progressive, maximale le jour même.
    if (s.lastMinuteDays > 0 && ahead < s.lastMinuteDays && s.lastMinutePct > 0) {
      const pct = s.lastMinutePct * (1 - ahead / s.lastMinuteDays);
      if (pct >= 1) {
        price *= 1 - pct / 100;
        reasons.push(`Dernière minute ${fmtPct(-pct)}`);
      }
    }

    // Trou de 1 ou 2 nuits coincé entre deux séjours : difficile à louer.
    let runStart = d;
    while (isFree(addDays(runStart, -1)) && diffDays(addDays(runStart, -1), d) < 3) runStart = addDays(runStart, -1);
    let runEnd = d;
    while (isFree(addDays(runEnd, 1)) && diffDays(d, addDays(runEnd, 1)) < 3) runEnd = addDays(runEnd, 1);
    const runLen = diffDays(runStart, runEnd) + 1;
    const orphan = runLen <= 2 && !isFree(addDays(runStart, -1)) && !isFree(addDays(runEnd, 1));
    if (orphan && s.orphanPct) {
      price *= 1 - s.orphanPct / 100;
      reasons.push(`Trou de ${runLen} nuit${runLen > 1 ? "s" : ""} ${fmtPct(-s.orphanPct)}`);
    }

    let atFloor = false;
    let atCeiling = false;
    if (price < s.minPrice) {
      price = s.minPrice;
      atFloor = true;
      reasons.push(`Plancher ${s.minPrice} € atteint`);
    }
    if (price > s.maxPrice) {
      price = s.maxPrice;
      atCeiling = true;
      reasons.push(`Plafond ${s.maxPrice} € atteint`);
    }
    out.set(d, { date: d, price: Math.round(Math.round(price * 100) / 100), reasons, orphan, atFloor, atCeiling });
  }
  return out;
}

/** Regroupe les nuits consécutives au même prix, pour les reporter facilement dans les plateformes. */
export function priceRanges(prices: NightPrice[]): { first: string; last: string; nights: number; price: number; orphan: boolean }[] {
  const sorted = [...prices].sort((a, b) => a.date.localeCompare(b.date));
  const ranges: { first: string; last: string; nights: number; price: number; orphan: boolean }[] = [];
  for (const p of sorted) {
    const cur = ranges[ranges.length - 1];
    if (cur && cur.price === p.price && addDays(cur.last, 1) === p.date && cur.orphan === p.orphan) {
      cur.last = p.date;
      cur.nights++;
    } else {
      ranges.push({ first: p.date, last: p.date, nights: 1, price: p.price, orphan: p.orphan });
    }
  }
  return ranges;
}

/** Nuits occupées d'un logement à partir des séjours. */
export function occupiedNights(stays: { startDate: string; endDate: string; status: string }[]): Set<string> {
  const set = new Set<string>();
  for (const s of stays) {
    if (s.status !== "CONFIRMED") continue;
    for (let d = s.startDate; d < s.endDate; d = addDays(d, 1)) set.add(d);
  }
  return set;
}

export function settingsFromProperty(p: {
  basePrice: number; minPrice: number; maxPrice: number; weekendPct: number; monthPcts: string;
  lastMinuteDays: number; lastMinutePct: number; orphanPct: number; targetOccupancy: number; priceEvents: string;
}): PricingSettings {
  return {
    basePrice: p.basePrice,
    minPrice: p.minPrice,
    maxPrice: Math.max(p.maxPrice, p.minPrice),
    weekendPct: p.weekendPct,
    monthPcts: parseMonthPcts(p.monthPcts),
    lastMinuteDays: p.lastMinuteDays,
    lastMinutePct: p.lastMinutePct,
    orphanPct: p.orphanPct,
    targetOccupancy: p.targetOccupancy,
    events: parseEvents(p.priceEvents),
  };
}
