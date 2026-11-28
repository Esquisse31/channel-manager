// Logique pure de synchronisation : compare ce qui est en base avec le flux reçu.
import type { IcalEvent } from "./ical/parse";
import type { Platform } from "./constants";

export type ExistingImported = {
  id: number;
  uid: string | null;
  startDate: string;
  endDate: string;
  status: string;
  summary: string;
  description: string;
  isBlock: boolean;
};

export type ImportedFields = {
  uid: string;
  startDate: string;
  endDate: string;
  summary: string;
  description: string;
  isBlock: boolean;
  platformUrl: string;
  phoneLast4: string;
};

export type ReconcilePlan = {
  create: ImportedFields[];
  update: { id: number; data: ImportedFields & { status: "CONFIRMED" } }[];
  cancel: number[];
  unchanged: number[];
};

/** Distingue une vraie réservation d'une simple indisponibilité. */
export function classify(platform: Platform, summary: string): { isBlock: boolean } {
  if (platform === "AIRBNB") {
    // Airbnb : "Reserved" = réservation, "Airbnb (Not available)" = dates bloquées.
    return { isBlock: /not available|indisponible|blocked|bloqu/i.test(summary) };
  }
  // Booking : tout est "CLOSED - Not available" (réservation OU fermeture) → traité comme réservation.
  return { isBlock: false };
}

export function extractDetails(description: string): { platformUrl: string; phoneLast4: string } {
  const url = description.match(/https?:\/\/\S+/)?.[0] ?? "";
  const phone = description.match(/\(Last 4 Digits\):\s*(\d{4})/i)?.[1] ?? description.match(/(\d{4})\s*$/m)?.[1] ?? "";
  return { platformUrl: url, phoneLast4: /last 4/i.test(description) ? phone : "" };
}

export function toImportedFields(platform: Platform, ev: IcalEvent): ImportedFields {
  return {
    uid: ev.uid,
    startDate: ev.start,
    endDate: ev.end,
    summary: ev.summary,
    description: ev.description,
    isBlock: classify(platform, ev.summary).isBlock,
    ...extractDetails(ev.description),
  };
}

export function planReconcile(
  platform: Platform,
  existing: ExistingImported[],
  events: IcalEvent[],
  today: string,
): ReconcilePlan {
  const plan: ReconcilePlan = { create: [], update: [], cancel: [], unchanged: [] };
  const byUid = new Map(existing.filter((e) => e.uid).map((e) => [e.uid!, e]));
  const seen = new Set<string>();

  for (const ev of events) {
    if (seen.has(ev.uid)) continue; // UID en double dans le flux : on garde le premier
    seen.add(ev.uid);
    const fields = toImportedFields(platform, ev);
    const cur = byUid.get(ev.uid);
    if (!cur) {
      plan.create.push(fields);
      continue;
    }
    const changed =
      cur.startDate !== fields.startDate ||
      cur.endDate !== fields.endDate ||
      cur.summary !== fields.summary ||
      cur.description !== fields.description ||
      cur.isBlock !== fields.isBlock ||
      cur.status !== "CONFIRMED";
    if (changed) plan.update.push({ id: cur.id, data: { ...fields, status: "CONFIRMED" } });
    else plan.unchanged.push(cur.id);
  }

  for (const cur of existing) {
    if (cur.status !== "CONFIRMED") continue;
    if (cur.uid && seen.has(cur.uid)) continue;
    // Disparu du flux. Les plateformes retirent les séjours passés : on ne les annule pas.
    if (cur.endDate > today) plan.cancel.push(cur.id);
  }
  return plan;
}
