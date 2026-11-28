import { loadStays } from "@/lib/stays";
import { csvResponse, toCsv } from "@/lib/csv";
import { formatShortFR, isISODate } from "@/lib/dates";
import { effectiveCommission } from "@/lib/money";
import { SOURCE_LABEL, STATUS_LABEL, type Source } from "@/lib/constants";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const from = isISODate(u.searchParams.get("from") ?? "") ? u.searchParams.get("from")! : "1900-01-01";
  const to = isISODate(u.searchParams.get("to") ?? "") ? u.searchParams.get("to")! : "2999-01-01";
  const withCancelled = u.searchParams.get("cancelled") === "1";
  const { stays } = await loadStays({ includeCancelled: withCancelled });
  const rows = stays
    .filter((s) => s.startDate >= from && s.startDate < to)
    .filter((s) => s.source !== "BLOCK" && !s.importedBlock && !s.echo)
    .map((s) => {
      const com = s.status === "CONFIRMED" ? effectiveCommission(s, s.property) : 0;
      return [
        s.id,
        s.property.name,
        SOURCE_LABEL[s.source as Source],
        formatShortFR(s.startDate),
        formatShortFR(s.endDate),
        s.nights,
        s.guestName,
        s.guestsCount,
        s.phone,
        s.email,
        s.amount,
        s.amount != null ? com : null,
        s.amount != null ? s.amount - com : null,
        STATUS_LABEL[s.status],
        s.notes,
      ];
    });
  const csv = toCsv(
    ["N°", "Logement", "Plateforme", "Arrivée", "Départ", "Nuits", "Voyageur", "Personnes", "Téléphone", "Email", "Montant brut (€)", "Commission (€)", "Net (€)", "Statut", "Notes"],
    rows,
  );
  return csvResponse(`reservations_${from}_${to}.csv`, csv);
}
