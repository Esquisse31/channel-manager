import { describe, expect, it } from "vitest";
import { selectExportEvents } from "@/lib/export-events";
import type { StayLike } from "@/lib/overlaps";

const today = "2026-11-28";
const s = (id: number, p: Partial<StayLike>): StayLike => ({
  id, propertyId: 1, source: "AIRBNB", isBlock: false, status: "CONFIRMED", startDate: "2026-12-01", endDate: "2026-12-03", ...p,
});

describe("selectExportEvents", () => {
  const items = [
    s(1, { source: "AIRBNB", startDate: "2026-12-05", endDate: "2026-12-10" }),
    s(2, { source: "BOOKING", startDate: "2026-12-12", endDate: "2026-12-15" }),
    s(3, { source: "DIRECT", startDate: "2026-12-20", endDate: "2026-12-23" }),
    s(4, { source: "BLOCK", startDate: "2027-01-10", endDate: "2027-01-20" }),
    s(5, { source: "AIRBNB", isBlock: true, startDate: "2027-02-01", endDate: "2027-02-05" }),
    s(6, { source: "BOOKING", status: "CANCELLED", startDate: "2027-03-01", endDate: "2027-03-05" }),
    s(7, { source: "BOOKING", startDate: "2026-09-01", endDate: "2026-09-05" }), // trop ancien
    s(8, { source: "BOOKING", startDate: "2026-12-05", endDate: "2026-12-10" }), // écho du n°1
  ];

  it("l'iCal pour Airbnb contient Booking, directes et blocages manuels", () => {
    const ev = selectExportEvents("AIRBNB", items, today);
    expect(ev.map((e) => e.uid)).toEqual(["cm-2@channel-manager", "cm-3@channel-manager", "cm-4@channel-manager"]);
    expect(ev.map((e) => e.summary)).toEqual(["Réservé", "Réservé", "Indisponible"]);
  });

  it("l'iCal pour Booking contient Airbnb, directes et blocages manuels, sans échos", () => {
    const ev = selectExportEvents("BOOKING", items, today);
    expect(ev.map((e) => e.uid)).toEqual(["cm-1@channel-manager", "cm-3@channel-manager", "cm-4@channel-manager"]);
  });

  it("ne publie aucun nom de voyageur", () => {
    const ev = selectExportEvents("BOOKING", items, today);
    expect(ev.every((e) => e.summary === "Réservé" || e.summary === "Indisponible")).toBe(true);
  });
});
