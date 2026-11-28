import type { Property, Reservation } from "@/generated/prisma/client";

export const eur = (n: number | null | undefined) =>
  n == null ? "—" : new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n);

export const pct = (n: number) => new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 0 }).format(n);

/** Taux de commission par défaut du logement pour une source. */
export function defaultRate(p: Pick<Property, "airbnbCommission" | "bookingCommission">, source: string): number {
  if (source === "AIRBNB") return p.airbnbCommission;
  if (source === "BOOKING") return p.bookingCommission;
  return 0;
}

/** Commission saisie, sinon calculée avec le taux par défaut. */
export function effectiveCommission(
  r: Pick<Reservation, "amount" | "commission" | "source">,
  p: Pick<Property, "airbnbCommission" | "bookingCommission">,
): number {
  if (r.commission != null) return r.commission;
  if (r.amount == null) return 0;
  return Math.round(r.amount * defaultRate(p, r.source)) / 100;
}

export function parseAmount(v: FormDataEntryValue | null): number | null {
  if (v == null) return null;
  const s = String(v).replace(/\s|€/g, "").replace(",", ".");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}
