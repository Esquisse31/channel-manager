import { db } from "./db";
import { conflictIds, findConflicts, findEchoIds, isCountable, isImportedBlock } from "./overlaps";
import type { Property, Reservation } from "@/generated/prisma/client";

export type Stay = Reservation & {
  property: Property;
  echo: boolean;
  conflict: boolean;
  importedBlock: boolean;
  countable: boolean;
  nights: number;
};

/**
 * Charge les séjours (tous logements) avec leurs indicateurs calculés.
 * Les échos et conflits sont calculés sur l'ensemble pour rester justes.
 */
export async function loadStays(opts: { from?: string; to?: string; includeCancelled?: boolean } = {}) {
  const rows = await db.reservation.findMany({
    where: {
      ...(opts.includeCancelled ? {} : { status: "CONFIRMED" }),
      ...(opts.to ? { startDate: { lt: opts.to } } : {}),
      ...(opts.from ? { endDate: { gt: opts.from } } : {}),
    },
    include: { property: true },
    orderBy: [{ startDate: "asc" }, { id: "asc" }],
  });
  const echoes = findEchoIds(rows);
  const conflicts = findConflicts(rows);
  const inConflict = conflictIds(conflicts);
  const stays: Stay[] = rows.map((r) => ({
    ...r,
    echo: echoes.has(r.id),
    conflict: inConflict.has(r.id),
    importedBlock: isImportedBlock(r),
    countable: isCountable(r, echoes),
    nights: Math.round((Date.parse(r.endDate) - Date.parse(r.startDate)) / 86400000),
  }));
  const byId = new Map(stays.map((s) => [s.id, s]));
  return { stays, conflicts: conflicts.map((c) => ({ a: byId.get(c.a.id)!, b: byId.get(c.b.id)! })) };
}

/** Réservation "réelle" avec un voyageur (exclut blocages manuels et importés). */
export const isGuestStay = (s: Stay) => s.countable && s.source !== "BLOCK";
