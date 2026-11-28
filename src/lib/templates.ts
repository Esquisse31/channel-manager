import { diffDays, formatDateFR } from "./dates";
import { eur } from "./money";
import type { Property, Reservation } from "@/generated/prisma/client";

export const TEMPLATE_VARIABLES: { key: string; label: string }[] = [
  { key: "prénom", label: "Prénom du voyageur" },
  { key: "nom", label: "Nom complet" },
  { key: "date_arrivée", label: "Date d'arrivée" },
  { key: "date_départ", label: "Date de départ" },
  { key: "nb_nuits", label: "Nombre de nuits" },
  { key: "nb_voyageurs", label: "Nombre de voyageurs" },
  { key: "logement", label: "Nom du logement" },
  { key: "adresse", label: "Adresse du logement" },
  { key: "heure_arrivée", label: "Heure d'arrivée" },
  { key: "heure_départ", label: "Heure de départ" },
  { key: "montant", label: "Montant du séjour" },
];

export function templateValues(
  r: Pick<Reservation, "guestName" | "startDate" | "endDate" | "guestsCount" | "amount">,
  p: Pick<Property, "name" | "address" | "checkInTime" | "checkOutTime">,
): Record<string, string> {
  const name = r.guestName.trim();
  return {
    prénom: name.split(/\s+/)[0] || "",
    nom: name,
    date_arrivée: formatDateFR(r.startDate),
    date_départ: formatDateFR(r.endDate),
    nb_nuits: String(diffDays(r.startDate, r.endDate)),
    nb_voyageurs: r.guestsCount ? String(r.guestsCount) : "",
    logement: p.name,
    adresse: p.address,
    heure_arrivée: p.checkInTime,
    heure_départ: p.checkOutTime,
    montant: r.amount != null ? eur(r.amount) : "",
  };
}

/** Remplace les {variables}. Une variable inconnue ou vide reste visible pour qu'on la complète. */
export function fillTemplate(body: string, values: Record<string, string>): string {
  return body.replace(/\{([^{}]+)\}/g, (m, key: string) => {
    const k = key.trim().toLowerCase();
    const v = values[k] ?? values[k.normalize("NFC")];
    return v ? v : m;
  });
}
