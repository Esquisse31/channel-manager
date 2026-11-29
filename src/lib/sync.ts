import { db } from "./db";
import { parseIcal } from "./ical/parse";
import { planReconcile } from "./reconcile";
import { todayISO } from "./dates";
import type { Platform } from "./constants";

const FETCH_TIMEOUT_MS = 20_000;

async function fetchCalendar(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": "ChannelManager/1.0 (iCal sync)", Accept: "text/calendar, */*" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    redirect: "follow",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`La plateforme a répondu ${res.status} ${res.statusText}`.trim());
  return res.text();
}

function humanError(e: unknown): string {
  if (e instanceof Error) {
    if (e.name === "TimeoutError") return "Délai dépassé : la plateforme n'a pas répondu en 20 secondes.";
    const cause = (e as Error & { cause?: { code?: string } }).cause;
    if (cause?.code === "ENOTFOUND") return "Adresse introuvable : vérifiez l'URL iCal.";
    return e.message;
  }
  return String(e);
}

export type SyncResult = { feedId: number; ok: boolean; message: string; added: number; updated: number; cancelled: number };

export async function syncFeed(feedId: number): Promise<SyncResult> {
  const t0 = Date.now();
  const feed = await db.feed.findUniqueOrThrow({ where: { id: feedId } });
  try {
    const text = await fetchCalendar(feed.url);
    const events = parseIcal(text);
    const existing = await db.reservation.findMany({
      where: { feedId: feed.id },
      select: { id: true, uid: true, startDate: true, endDate: true, status: true, summary: true, description: true, isBlock: true },
    });
    const plan = planReconcile(feed.platform as Platform, existing, events, todayISO());
    const now = new Date();

    await db.$transaction([
      ...plan.create.map((data) =>
        db.reservation.create({
          data: { ...data, propertyId: feed.propertyId, feedId: feed.id, source: feed.platform, status: "CONFIRMED", lastSeenAt: now },
        }),
      ),
      ...plan.update.map(({ id, data }) => db.reservation.update({ where: { id }, data: { ...data, lastSeenAt: now } })),
      db.reservation.updateMany({ where: { id: { in: plan.cancel } }, data: { status: "CANCELLED" } }),
      db.reservation.updateMany({ where: { id: { in: plan.unchanged } }, data: { lastSeenAt: now } }),
      db.feed.update({
        where: { id: feed.id },
        data: { lastSyncAt: now, lastSuccessAt: now, lastStatus: "OK", lastError: null, lastCount: events.length },
      }),
      db.syncLog.create({
        data: {
          feedId: feed.id,
          status: "OK",
          message: `${events.length} événement(s) reçu(s)`,
          added: plan.create.length,
          updated: plan.update.length,
          cancelled: plan.cancel.length,
          durationMs: Date.now() - t0,
        },
      }),
    ]);
    return { feedId, ok: true, message: `${events.length} événement(s)`, added: plan.create.length, updated: plan.update.length, cancelled: plan.cancel.length };
  } catch (e) {
    const message = humanError(e);
    await db.$transaction([
      db.feed.update({ where: { id: feed.id }, data: { lastSyncAt: new Date(), lastStatus: "ERROR", lastError: message } }),
      db.syncLog.create({ data: { feedId: feed.id, status: "ERROR", message, durationMs: Date.now() - t0 } }),
    ]);
    return { feedId, ok: false, message, added: 0, updated: 0, cancelled: 0 };
  }
}

let running: Promise<SyncResult[]> | null = null;

/** Synchronise tous les calendriers (une seule synchro à la fois). */
export function syncAll(): Promise<SyncResult[]> {
  if (running) return running;
  running = (async () => {
    try {
      const feeds = await db.feed.findMany({ select: { id: true } });
      const results: SyncResult[] = [];
      for (const f of feeds) results.push(await syncFeed(f.id));
      // E-mails de réservation arrivés avant leur réservation : on retente.
      try {
        const { retryPendingEmails } = await import("./inbound");
        await retryPendingEmails();
      } catch (e) {
        console.error("[e-mails] Échec du rapprochement :", e);
      }
      // On garde les 200 derniers journaux par calendrier.
      for (const f of feeds) {
        const old = await db.syncLog.findMany({ where: { feedId: f.id }, orderBy: { id: "desc" }, skip: 200, select: { id: true } });
        if (old.length) await db.syncLog.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
      }
      return results;
    } finally {
      running = null;
    }
  })();
  return running;
}
