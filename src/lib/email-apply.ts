// Rapprochement d'un e-mail de réservation avec une réservation importée par iCal.
import type { ParsedReservationEmail } from "./email-parse";

export type Candidate = {
  id: number;
  source: string;
  status: string;
  startDate: string;
  endDate: string;
  platformUrl: string;
  guestName: string;
  guestsCount: number | null;
  amount: number | null;
  commission: number | null;
  notes?: string;
};

/** 1) par code de confirmation (Airbnb le met dans le lien de la réservation) ; 2) par plateforme + dates exactes. */
export function matchReservation(p: ParsedReservationEmail, candidates: Candidate[]): Candidate | null {
  const same = candidates.filter((c) => c.source === p.platform);
  if (p.code) {
    const byCode = same.find((c) => c.platformUrl.toUpperCase().includes(p.code!.toUpperCase()));
    if (byCode) return byCode;
  }
  if (p.startDate) {
    // Booking ne donne que la date d'arrivée : on se contente de celle-ci.
    const byDates = same.filter((c) => c.startDate === p.startDate && (!p.endDate || c.endDate === p.endDate));
    if (byDates.length > 1 && !p.endDate) return byDates.find((c) => c.status === "CONFIRMED") ?? null;
    return byDates.find((c) => c.status === "CONFIRMED") ?? byDates[0] ?? null;
  }
  return null;
}

/** Ne remplit que les champs encore vides : une saisie manuelle n'est jamais écrasée. */
export function fillFromEmail(c: Candidate, p: ParsedReservationEmail) {
  const data: { guestName?: string; guestsCount?: number; amount?: number; commission?: number; platformUrl?: string; notes?: string } = {};
  if (!c.guestName.trim() && p.guestName) data.guestName = p.guestName;
  if (c.guestsCount == null && p.guests != null) data.guestsCount = p.guests;
  if (c.amount == null && p.amount != null) data.amount = p.amount;
  if (c.commission == null && p.commission != null) data.commission = p.commission;
  if (!c.platformUrl && p.link) data.platformUrl = p.link;
  if (p.platform === "BOOKING" && p.code && !(c.notes ?? "").includes(p.code)) {
    data.notes = [`Réservation Booking n° ${p.code}`, c.notes ?? ""].filter(Boolean).join("\n");
  }
  return data;
}
