import { db } from "./db";
import { parseReservationEmail, type ParsedReservationEmail } from "./email-parse";
import { fillFromEmail, matchReservation } from "./email-apply";

export type InboundPayload = { messageId: string; from: string; subject: string; date: string; body: string };

/** Enregistre un e-mail reçu (sans son contenu) et tente de l'appliquer. */
export async function receiveEmail(p: InboundPayload) {
  const existing = await db.inboundEmail.findUnique({ where: { messageId: p.messageId } });
  if (existing && existing.status === "APPLIED") return { status: existing.status, message: existing.message };
  const receivedAt = isNaN(Date.parse(p.date)) ? new Date() : new Date(p.date);
  const parsed = parseReservationEmail(p.from, p.subject, p.body.slice(0, 100_000), receivedAt);
  const platform = /airbnb/i.test(p.from) ? "AIRBNB" : /booking/i.test(p.from) ? "BOOKING" : null;
  const base = {
    receivedAt,
    sender: p.from.slice(0, 200),
    subject: p.subject.slice(0, 300),
    platform,
    code: parsed?.code ?? null,
    data: JSON.stringify(parsed ?? {}),
  };
  let status = "IGNORED";
  let message = "Pas un e-mail de réservation.";
  if (!parsed && platform === "BOOKING") {
    status = "UNREADABLE";
    message = "Format Booking pas encore pris en charge.";
  } else if (parsed && !parsed.startDate) {
    status = "UNREADABLE";
    message = "Dates introuvables dans l'e-mail.";
  } else if (parsed) {
    status = "PENDING";
    message = "En attente : la réservation n'est pas encore arrivée par la synchro iCal.";
  }
  const row = await db.inboundEmail.upsert({
    where: { messageId: p.messageId },
    create: { messageId: p.messageId, ...base, status, message },
    update: { ...base, status, message },
  });
  if (status === "PENDING") return applyEmail(row.id);
  return { status, message };
}

/** Applique un e-mail en attente à sa réservation, si elle existe. */
export async function applyEmail(id: number) {
  const row = await db.inboundEmail.findUniqueOrThrow({ where: { id } });
  const parsed = JSON.parse(row.data) as ParsedReservationEmail;
  const candidates = await db.reservation.findMany({
    where: { source: parsed.platform },
    select: { id: true, source: true, status: true, startDate: true, endDate: true, platformUrl: true, guestName: true, guestsCount: true, amount: true, commission: true, notes: true },
  });
  const match = matchReservation(parsed, candidates);
  if (!match) return { status: row.status, message: row.message };
  const data = fillFromEmail(match, parsed);
  if (Object.keys(data).length) await db.reservation.update({ where: { id: match.id }, data });
  const fields = Object.keys(data).map((k) => ({ guestName: "nom", guestsCount: "voyageurs", amount: "montant", commission: "commission", platformUrl: "lien Booking", notes: "n° de réservation" } as Record<string, string>)[k]);
  const message = fields.length ? `Complété : ${fields.join(", ")}.` : "Réservation déjà complète.";
  await db.inboundEmail.update({ where: { id }, data: { status: "APPLIED", reservationId: match.id, message } });
  return { status: "APPLIED", message };
}

/** Après chaque synchro : retente les e-mails arrivés avant leur réservation. */
export async function retryPendingEmails() {
  const pending = await db.inboundEmail.findMany({ where: { status: "PENDING" }, select: { id: true } });
  for (const p of pending) await applyEmail(p.id);
}
