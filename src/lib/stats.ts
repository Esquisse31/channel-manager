import { addDays, addMonths, diffDays, maxDate, minDate } from "./dates";
import { effectiveCommission } from "./money";
import type { Stay } from "./stays";

/** Taux d'occupation : nuits réservées / nuits disponibles, sur la période [from, to). */
export function occupancy(stays: Stay[], propertyCount: number, from: string, to: string) {
  const total = diffDays(from, to) * propertyCount;
  // Une nuit occupée par deux séjours (double réservation) ne compte qu'une fois.
  const nights = new Set<string>();
  for (const s of stays) {
    if (!s.countable || s.source === "BLOCK") continue;
    const end = minDate(s.endDate, to);
    for (let d = maxDate(s.startDate, from); d < end; d = addDays(d, 1)) nights.add(`${s.propertyId}|${d}`);
  }
  const booked = nights.size;
  return { booked, total, rate: total ? booked / total : 0 };
}

export type RevenueRow = { gross: number; commission: number; net: number; count: number; nights: number };
const emptyRow = (): RevenueRow => ({ gross: 0, commission: 0, net: 0, count: 0, nights: 0 });

/** Revenus par mois d'arrivée et par source. */
export function revenueByMonth(stays: Stay[], year: number) {
  const months: { month: string; bySource: Record<string, RevenueRow>; total: RevenueRow }[] = [];
  for (let m = 0; m < 12; m++) {
    months.push({ month: addMonths(`${year}-01-01`, m), bySource: {}, total: emptyRow() });
  }
  for (const s of stays) {
    if (!s.countable || s.source === "BLOCK") continue;
    if (!s.startDate.startsWith(String(year))) continue;
    const m = months[Number(s.startDate.slice(5, 7)) - 1];
    const gross = s.amount ?? 0;
    const commission = effectiveCommission(s, s.property);
    for (const row of [(m.bySource[s.source] ??= emptyRow()), m.total]) {
      row.gross += gross;
      row.commission += commission;
      row.net += gross - commission;
      row.count += 1;
      row.nights += s.nights;
    }
  }
  return months;
}
