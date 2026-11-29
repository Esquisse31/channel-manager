"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { checkPassword, createSessionValue, SESSION_COOKIE, SESSION_DAYS } from "@/lib/auth";
import { syncAll, syncFeed } from "@/lib/sync";
import { newToken } from "@/lib/tokens";
import { parseAmount } from "@/lib/money";
import { addDays, isISODate } from "@/lib/dates";
import { PLATFORMS, type Platform } from "@/lib/constants";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const int = (fd: FormData, k: string) => {
  const n = parseInt(str(fd, k), 10);
  return Number.isFinite(n) ? n : null;
};
const num = (fd: FormData, k: string, fallback: number) => parseAmount(fd.get(k)) ?? fallback;

function back(path: string, msg?: string, kind: "ok" | "err" = "ok"): never {
  revalidatePath("/", "layout");
  if (!msg) redirect(path);
  const sep = path.includes("?") ? "&" : "?";
  redirect(`${path}${sep}${kind}=${encodeURIComponent(msg)}`);
}

/* ---------- Connexion ---------- */

export async function login(_: unknown, fd: FormData): Promise<{ error: string }> {
  // Petite pause pour freiner les essais en rafale.
  await new Promise((r) => setTimeout(r, 400));
  if (!process.env.APP_PASSWORD) {
    return { error: "Aucun mot de passe n'est configuré : lancez « npm run setup » dans le Terminal, puis relancez l'application." };
  }
  if (!(await checkPassword(str(fd, "password")))) return { error: "Mot de passe incorrect." };
  (await cookies()).set(SESSION_COOKIE, await createSessionValue(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && !(process.env.PUBLIC_URL ?? "").startsWith("http://"),
    maxAge: SESSION_DAYS * 86400,
    path: "/",
  });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/connexion");
}

/* ---------- Synchronisation ---------- */

export async function syncNow(fd: FormData) {
  const returnTo = str(fd, "returnTo") || "/";
  const feedId = int(fd, "feedId");
  const results = feedId ? [await syncFeed(feedId)] : await syncAll();
  if (results.length === 0) back(returnTo, "Aucun calendrier à synchroniser : ajoutez vos URL iCal dans « Logements ».", "err");
  const errors = results.filter((r) => !r.ok);
  const added = results.reduce((a, r) => a + r.added, 0);
  const updated = results.reduce((a, r) => a + r.updated, 0);
  const cancelled = results.reduce((a, r) => a + r.cancelled, 0);
  const summary = `${added} nouvelle(s), ${updated} modifiée(s), ${cancelled} annulée(s)`;
  if (errors.length) back(returnTo, `Synchro terminée avec ${errors.length} erreur(s) — ${summary}. Détails dans « Logements ».`, "err");
  back(returnTo, `Synchro réussie : ${summary}.`);
}

/* ---------- Logements ---------- */

function propertyData(fd: FormData) {
  return {
    name: str(fd, "name") || "Logement",
    address: str(fd, "address"),
    capacity: int(fd, "capacity") ?? 2,
    checkInTime: str(fd, "checkInTime") || "16:00",
    checkOutTime: str(fd, "checkOutTime") || "11:00",
    airbnbCommission: num(fd, "airbnbCommission", 15),
    bookingCommission: num(fd, "bookingCommission", 17),
    cleaningFee: num(fd, "cleaningFee", 0),
  };
}

export async function createProperty(fd: FormData) {
  const p = await db.property.create({
    data: { ...propertyData(fd), exportTokenAirbnb: newToken(), exportTokenBooking: newToken() },
  });
  back(`/logements/${p.id}`, "Logement créé. Ajoutez maintenant ses URL iCal.");
}

export async function updateProperty(fd: FormData) {
  const id = int(fd, "id")!;
  await db.property.update({ where: { id }, data: propertyData(fd) });
  back(`/logements/${id}`, "Logement enregistré.");
}

export async function deleteProperty(fd: FormData) {
  const id = int(fd, "id")!;
  if ((await db.property.count()) <= 1) back(`/logements/${id}`, "Impossible de supprimer le dernier logement.", "err");
  await db.property.delete({ where: { id } });
  back("/logements", "Logement supprimé.");
}

export async function regenerateToken(fd: FormData) {
  const id = int(fd, "id")!;
  const platform = str(fd, "platform") as Platform;
  await db.property.update({
    where: { id },
    data: platform === "AIRBNB" ? { exportTokenAirbnb: newToken() } : { exportTokenBooking: newToken() },
  });
  back(`/logements/${id}`, "Nouvelle URL générée. Pensez à la recoller dans la plateforme : l'ancienne ne fonctionne plus.");
}

/* ---------- Calendriers importés ---------- */

export async function saveFeed(fd: FormData) {
  const propertyId = int(fd, "propertyId")!;
  const platform = str(fd, "platform") as Platform;
  const url = str(fd, "url");
  const path = `/logements/${propertyId}`;
  if (!PLATFORMS.includes(platform)) back(path, "Plateforme inconnue.", "err");

  if (!url) {
    const feed = await db.feed.findUnique({ where: { propertyId_platform: { propertyId, platform } } });
    if (feed) await db.feed.delete({ where: { id: feed.id } });
    back(path, "URL supprimée. Les réservations déjà importées sont conservées.");
  }
  if (!/^https?:\/\//i.test(url) && !/^webcal:\/\//i.test(url)) back(path, "L'URL doit commencer par https://", "err");
  const clean = url.replace(/^webcal:\/\//i, "https://");
  if (clean.includes("/ical/") && clean.includes((process.env.PUBLIC_URL ?? "##").replace(/\/+$/, ""))) {
    back(path, "C'est l'URL d'export de cette application : collez ici l'URL fournie par la plateforme.", "err");
  }
  const feed = await db.feed.upsert({
    where: { propertyId_platform: { propertyId, platform } },
    create: { propertyId, platform, url: clean },
    update: { url: clean },
  });
  const r = await syncFeed(feed.id);
  if (!r.ok) back(path, `URL enregistrée, mais la synchro a échoué : ${r.message}`, "err");
  back(path, `URL enregistrée et synchronisée : ${r.added} séjour(s) importé(s).`);
}

/* ---------- Réservations ---------- */

function guestFields(fd: FormData) {
  return {
    guestName: str(fd, "guestName"),
    guestsCount: int(fd, "guestsCount"),
    phone: str(fd, "phone"),
    email: str(fd, "email"),
    amount: parseAmount(fd.get("amount")),
    commission: parseAmount(fd.get("commission")),
    notes: str(fd, "notes"),
  };
}

function readDates(fd: FormData, path: string) {
  const startDate = str(fd, "startDate");
  const endDate = str(fd, "endDate");
  if (!isISODate(startDate) || !isISODate(endDate)) back(path, "Dates invalides.", "err");
  if (endDate <= startDate) back(path, "La date de départ doit être après la date d'arrivée.", "err");
  return { startDate, endDate };
}

export async function createReservation(fd: FormData) {
  const source = str(fd, "source") === "BLOCK" ? "BLOCK" : "DIRECT";
  const propertyId = int(fd, "propertyId")!;
  const dates = readDates(fd, `/reservations/nouvelle?type=${source === "BLOCK" ? "blocage" : "directe"}`);
  const r = await db.reservation.create({
    data: {
      propertyId,
      source,
      ...dates,
      status: "CONFIRMED",
      ...(source === "BLOCK" ? { notes: str(fd, "notes"), summary: str(fd, "reason") } : guestFields(fd)),
    },
  });
  if (source === "BLOCK") back(`/planning?d=${addDays(dates.startDate, -3)}`, "Dates bloquées. Elles seront transmises à Airbnb et Booking à leur prochaine lecture.");
  back(`/reservations/${r.id}`, "Réservation directe ajoutée.");
}

export async function updateReservation(fd: FormData) {
  const id = int(fd, "id")!;
  const path = `/reservations/${id}`;
  const r = await db.reservation.findUniqueOrThrow({ where: { id } });
  const manual = r.source === "DIRECT" || r.source === "BLOCK";
  const data: Record<string, unknown> =
    r.source === "BLOCK" ? { summary: str(fd, "reason"), notes: str(fd, "notes") } : guestFields(fd);
  if (manual) Object.assign(data, readDates(fd, path), { propertyId: int(fd, "propertyId") ?? r.propertyId });
  if (manual && str(fd, "status")) data.status = str(fd, "status") === "CANCELLED" ? "CANCELLED" : "CONFIRMED";
  await db.reservation.update({ where: { id }, data });
  back(path, "Enregistré.");
}

export async function deleteReservation(fd: FormData) {
  const id = int(fd, "id")!;
  const r = await db.reservation.findUniqueOrThrow({ where: { id } });
  if (r.feedId) back(`/reservations/${id}`, "Une réservation importée ne peut pas être supprimée : elle reviendrait à la prochaine synchro.", "err");
  await db.reservation.delete({ where: { id } });
  back(r.source === "BLOCK" ? "/calendrier" : "/reservations", r.source === "BLOCK" ? "Blocage supprimé." : "Réservation supprimée.");
}

/* ---------- Ménages ---------- */

export async function updateCleaning(fd: FormData) {
  const reservationId = int(fd, "reservationId")!;
  const returnTo = str(fd, "returnTo") || "/menages";
  const date = str(fd, "date");
  const data = {
    date: isISODate(date) ? date : null,
    status: str(fd, "status") === "DONE" ? "DONE" : "TODO",
    assignee: str(fd, "assignee"),
    notes: str(fd, "notes"),
  };
  await db.cleaning.upsert({ where: { reservationId }, create: { reservationId, ...data }, update: data });
  back(returnTo);
}

export async function toggleCleaning(fd: FormData) {
  const reservationId = int(fd, "reservationId")!;
  const done = str(fd, "done") === "1";
  await db.cleaning.upsert({
    where: { reservationId },
    create: { reservationId, status: done ? "DONE" : "TODO" },
    update: { status: done ? "DONE" : "TODO" },
  });
  back(str(fd, "returnTo") || "/menages");
}

/* ---------- Modèles de messages ---------- */

export async function saveTemplate(fd: FormData) {
  const id = int(fd, "id");
  const data = { name: str(fd, "name") || "Modèle", body: String(fd.get("body") ?? "") };
  if (id) await db.messageTemplate.update({ where: { id }, data });
  else await db.messageTemplate.create({ data: { ...data, sortOrder: (await db.messageTemplate.count()) } });
  back("/messages", "Modèle enregistré.");
}

export async function deleteTemplate(fd: FormData) {
  await db.messageTemplate.delete({ where: { id: int(fd, "id")! } });
  back("/messages", "Modèle supprimé.");
}

/* ---------- Actions rapides (planning, panneau latéral) : pas de redirection ---------- */

export type QuickResult = { ok: true; id?: number; message?: string } | { ok: false; error: string };

export async function quickCreate(input: {
  propertyId: number;
  source: "DIRECT" | "BLOCK";
  startDate: string;
  endDate: string;
  guestName?: string;
  guestsCount?: number | null;
  phone?: string;
  amount?: number | null;
  notes?: string;
  reason?: string;
}): Promise<QuickResult> {
  if (!isISODate(input.startDate) || !isISODate(input.endDate) || input.endDate <= input.startDate) {
    return { ok: false, error: "Dates invalides." };
  }
  if (input.source === "DIRECT" && !input.guestName?.trim()) return { ok: false, error: "Indiquez le nom du voyageur." };
  const r = await db.reservation.create({
    data: {
      propertyId: input.propertyId,
      source: input.source,
      startDate: input.startDate,
      endDate: input.endDate,
      status: "CONFIRMED",
      guestName: input.guestName?.trim() ?? "",
      guestsCount: input.guestsCount ?? null,
      phone: input.phone?.trim() ?? "",
      amount: input.amount ?? null,
      notes: input.notes?.trim() ?? "",
      summary: input.reason?.trim() ?? "",
    },
  });
  revalidatePath("/", "layout");
  return { ok: true, id: r.id, message: input.source === "BLOCK" ? "Dates bloquées." : "Réservation ajoutée." };
}

export async function quickSave(_: unknown, fd: FormData): Promise<QuickResult> {
  const id = int(fd, "id");
  if (!id) return { ok: false, error: "Réservation introuvable." };
  const r = await db.reservation.findUnique({ where: { id } });
  if (!r) return { ok: false, error: "Réservation introuvable." };
  if (r.source === "BLOCK") {
    await db.reservation.update({ where: { id }, data: { summary: str(fd, "reason"), notes: str(fd, "notes") } });
  } else {
    await db.reservation.update({ where: { id }, data: guestFields(fd) });
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Enregistré ✓" };
}

export async function quickDelete(id: number): Promise<QuickResult> {
  const r = await db.reservation.findUnique({ where: { id } });
  if (!r) return { ok: false, error: "Introuvable." };
  if (r.feedId) return { ok: false, error: "Une réservation importée se modifie sur la plateforme." };
  await db.reservation.delete({ where: { id } });
  revalidatePath("/", "layout");
  return { ok: true, message: "Supprimé." };
}

/* ---------- Tarifs ---------- */

export async function savePricing(fd: FormData) {
  const id = int(fd, "id")!;
  const path = `/tarifs?p=${id}`;
  const minPrice = num(fd, "minPrice", 70);
  const basePrice = num(fd, "basePrice", 110);
  const maxPrice = num(fd, "maxPrice", 170);
  if (minPrice <= 0 || basePrice < minPrice || maxPrice < basePrice) {
    back(path, "Les prix doivent respecter : plancher ≤ prix de base ≤ maximum.", "err");
  }
  const months = Array.from({ length: 12 }, (_, i) => num(fd, `m${i}`, 0));
  await db.property.update({
    where: { id },
    data: {
      minPrice,
      basePrice,
      maxPrice,
      weekendPct: num(fd, "weekendPct", 0),
      monthPcts: JSON.stringify(months),
      lastMinuteDays: Math.max(0, int(fd, "lastMinuteDays") ?? 0),
      lastMinutePct: Math.min(60, Math.max(0, num(fd, "lastMinutePct", 0))),
      orphanPct: Math.min(50, Math.max(0, num(fd, "orphanPct", 0))),
      bookingMarkupPct: num(fd, "bookingMarkupPct", 0),
      targetOccupancy: Math.min(100, Math.max(0, num(fd, "targetOccupancy", 75))),
    },
  });
  back(path, "Réglages enregistrés, prix recalculés.");
}

export async function addPriceEvent(fd: FormData) {
  const id = int(fd, "id")!;
  const path = `/tarifs?p=${id}`;
  const first = str(fd, "first");
  const last = str(fd, "last") || first;
  if (!isISODate(first) || !isISODate(last) || last < first) back(path, "Dates de l'événement invalides.", "err");
  const p = await db.property.findUniqueOrThrow({ where: { id } });
  const { parseEvents } = await import("@/lib/pricing");
  const events = parseEvents(p.priceEvents);
  events.push({ start: first, end: addDays(last, 1), pct: num(fd, "pct", 0), label: str(fd, "label") || "Événement" });
  events.sort((a, b) => a.start.localeCompare(b.start));
  await db.property.update({ where: { id }, data: { priceEvents: JSON.stringify(events) } });
  back(path, "Période ajoutée.");
}

export async function deletePriceEvent(fd: FormData) {
  const id = int(fd, "id")!;
  const index = int(fd, "index")!;
  const p = await db.property.findUniqueOrThrow({ where: { id } });
  const { parseEvents } = await import("@/lib/pricing");
  const events = parseEvents(p.priceEvents);
  events.splice(index, 1);
  await db.property.update({ where: { id }, data: { priceEvents: JSON.stringify(events) } });
  back(`/tarifs?p=${id}`, "Période supprimée.");
}

/* ---------- E-mails automatiques ---------- */

export async function retryEmails() {
  const { retryPendingEmails } = await import("@/lib/inbound");
  await retryPendingEmails();
  back("/emails", "Rapprochement relancé.");
}
