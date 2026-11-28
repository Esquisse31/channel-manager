// Détection des chevauchements (doubles réservations) et des "échos".
//
// Un écho, c'est une plateforme qui nous renvoie une date qu'on lui a nous-mêmes
// transmise via notre iCal d'export (ex. Booking réexporte un séjour Airbnb).
// On le reconnaît : événement importé d'une plateforme, aux mêmes dates exactes
// qu'une réservation venant d'une autre source.

export type StayLike = {
  id: number;
  propertyId: number;
  source: string;
  isBlock: boolean;
  startDate: string;
  endDate: string;
  status: string;
};

const IMPORTED = new Set(["AIRBNB", "BOOKING"]);

export const isImported = (r: StayLike) => IMPORTED.has(r.source);
/** Blocage "Not available" importé d'une plateforme : information seulement. */
export const isImportedBlock = (r: StayLike) => isImported(r) && r.isBlock;

export function overlaps(a: { startDate: string; endDate: string }, b: { startDate: string; endDate: string }) {
  // Intervalles [arrivée, départ) : un départ et une arrivée le même jour ne se chevauchent pas.
  return a.startDate < b.endDate && b.startDate < a.endDate;
}

export function findEchoIds<T extends StayLike>(items: T[]): Set<number> {
  const echoes = new Set<number>();
  const byKey = new Map<string, T[]>();
  for (const r of items) {
    if (r.status !== "CONFIRMED") continue;
    const k = `${r.propertyId}|${r.startDate}|${r.endDate}`;
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k)!.push(r);
  }
  for (const group of byKey.values()) {
    if (group.length < 2) continue;
    // L'original : d'abord une saisie dans l'app (directe / blocage manuel),
    // puis une réservation importée, puis un blocage importé ; à égalité, la plus ancienne.
    const rank = (r: StayLike) => (!isImported(r) ? 0 : r.isBlock ? 2 : 1);
    const original = [...group].sort((x, y) => rank(x) - rank(y) || x.id - y.id)[0];
    for (const r of group) {
      if (r.id !== original.id && isImported(r) && r.source !== original.source) echoes.add(r.id);
    }
  }
  return echoes;
}

/** Réservation qui compte vraiment (occupation, revenus, ménages, export). */
export function isCountable(r: StayLike, echoes: Set<number>): boolean {
  return r.status === "CONFIRMED" && !echoes.has(r.id) && !isImportedBlock(r);
}

export type Conflict<T> = { a: T; b: T };

/** Paires de séjours qui se chevauchent dans un même logement. */
export function findConflicts<T extends StayLike>(items: T[]): Conflict<T>[] {
  const echoes = findEchoIds(items);
  const candidates = items
    .filter((r) => isCountable(r, echoes))
    .sort((x, y) => (x.propertyId - y.propertyId) || x.startDate.localeCompare(y.startDate));
  const conflicts: Conflict<T>[] = [];
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const a = candidates[i];
      const b = candidates[j];
      if (b.propertyId !== a.propertyId) break;
      if (b.startDate >= a.endDate) continue; // triés par arrivée, mais un long séjour peut en couvrir plusieurs
      if (overlaps(a, b)) conflicts.push({ a, b });
    }
  }
  return conflicts;
}

export function conflictIds<T extends StayLike>(conflicts: Conflict<T>[]): Set<number> {
  const s = new Set<number>();
  for (const c of conflicts) {
    s.add(c.a.id);
    s.add(c.b.id);
  }
  return s;
}
