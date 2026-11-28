// Choix des événements publiés dans l'iCal d'export destiné à une plateforme.
import type { Platform } from "./constants";
import { findEchoIds, isImportedBlock, type StayLike } from "./overlaps";
import type { ExportEvent } from "./ical/generate";
import { addDays } from "./dates";

/**
 * On envoie à une plateforme tout ce qui doit bloquer ses dates, SAUF :
 * - ses propres réservations (elle les connaît déjà ; évite les boucles) ;
 * - les blocages "Not available" importés (souvent des échos, risque de blocage permanent) ;
 * - les échos et les séjours annulés ou terminés depuis plus de 30 jours.
 */
export function selectExportEvents<T extends StayLike>(target: Platform, items: T[], today: string): ExportEvent[] {
  const echoes = findEchoIds(items);
  const since = addDays(today, -30);
  return items
    .filter(
      (r) =>
        r.status === "CONFIRMED" &&
        r.source !== target &&
        !isImportedBlock(r) &&
        !echoes.has(r.id) &&
        r.endDate >= since,
    )
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map((r) => ({
      uid: `cm-${r.id}@channel-manager`,
      start: r.startDate,
      end: r.endDate,
      summary: r.source === "BLOCK" ? "Indisponible" : "Réservé",
    }));
}
