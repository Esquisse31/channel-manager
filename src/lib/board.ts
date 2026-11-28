// Données "à plat" transmises aux composants interactifs (planning, panneau latéral).
import type { Stay } from "./stays";
import { effectiveCommission } from "./money";

export type BoardProperty = {
  id: number;
  name: string;
  address: string;
  checkInTime: string;
  checkOutTime: string;
};

export type BoardStay = {
  id: number;
  propertyId: number;
  source: string;
  status: string;
  startDate: string;
  endDate: string;
  nights: number;
  guestName: string;
  guestsCount: number | null;
  phone: string;
  phoneLast4: string;
  email: string;
  amount: number | null;
  commission: number | null;
  commissionEff: number;
  notes: string;
  summary: string;
  platformUrl: string;
  importedBlock: boolean;
  echo: boolean;
  conflict: boolean;
  manual: boolean;
};

export type BoardTemplate = { id: number; name: string; body: string };

export function toBoardStay(s: Stay): BoardStay {
  return {
    id: s.id,
    propertyId: s.propertyId,
    source: s.source,
    status: s.status,
    startDate: s.startDate,
    endDate: s.endDate,
    nights: s.nights,
    guestName: s.guestName,
    guestsCount: s.guestsCount,
    phone: s.phone,
    phoneLast4: s.phoneLast4,
    email: s.email,
    amount: s.amount,
    commission: s.commission,
    commissionEff: effectiveCommission(s, s.property),
    notes: s.notes,
    summary: s.summary,
    platformUrl: s.platformUrl,
    importedBlock: s.importedBlock,
    echo: s.echo,
    conflict: s.conflict,
    manual: s.source === "DIRECT" || s.source === "BLOCK",
  };
}

export const toBoardProperty = (p: BoardProperty): BoardProperty => ({
  id: p.id,
  name: p.name,
  address: p.address,
  checkInTime: p.checkInTime,
  checkOutTime: p.checkOutTime,
});

export function stayLabel(s: Pick<BoardStay, "source" | "summary" | "importedBlock" | "echo" | "guestName">): string {
  if (s.source === "BLOCK") return s.summary || "Bloqué";
  if (s.importedBlock) return "Indispo. Airbnb";
  if (s.echo) return "Écho";
  if (s.guestName) return s.guestName;
  return s.source === "AIRBNB" ? "Airbnb" : s.source === "BOOKING" ? "Booking" : "Directe";
}
