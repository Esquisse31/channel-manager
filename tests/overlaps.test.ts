import { describe, expect, it } from "vitest";
import { findConflicts, findEchoIds, overlaps, type StayLike } from "@/lib/overlaps";

let nextId = 1;
const stay = (p: Partial<StayLike> & { startDate: string; endDate: string }): StayLike => ({
  id: nextId++,
  propertyId: 1,
  source: "AIRBNB",
  isBlock: false,
  status: "CONFIRMED",
  ...p,
});

describe("overlaps", () => {
  it("un départ et une arrivée le même jour ne se chevauchent pas", () => {
    expect(overlaps({ startDate: "2026-12-01", endDate: "2026-12-05" }, { startDate: "2026-12-05", endDate: "2026-12-08" })).toBe(false);
  });
  it("une nuit commune suffit", () => {
    expect(overlaps({ startDate: "2026-12-01", endDate: "2026-12-05" }, { startDate: "2026-12-04", endDate: "2026-12-08" })).toBe(true);
  });
  it("un séjour inclus dans un autre se chevauche", () => {
    expect(overlaps({ startDate: "2026-12-01", endDate: "2026-12-20" }, { startDate: "2026-12-05", endDate: "2026-12-06" })).toBe(true);
  });
});

describe("findConflicts", () => {
  it("détecte une double réservation Airbnb / Booking", () => {
    const a = stay({ source: "AIRBNB", startDate: "2026-12-05", endDate: "2026-12-10" });
    const b = stay({ source: "BOOKING", startDate: "2026-12-08", endDate: "2026-12-12" });
    const c = findConflicts([a, b]);
    expect(c).toHaveLength(1);
    expect([c[0].a.id, c[0].b.id].sort()).toEqual([a.id, b.id].sort());
  });

  it("ignore les séjours enchaînés (départ = arrivée)", () => {
    expect(findConflicts([
      stay({ source: "AIRBNB", startDate: "2026-12-05", endDate: "2026-12-10" }),
      stay({ source: "BOOKING", startDate: "2026-12-10", endDate: "2026-12-12" }),
    ])).toEqual([]);
  });

  it("ignore les réservations annulées", () => {
    expect(findConflicts([
      stay({ source: "AIRBNB", startDate: "2026-12-05", endDate: "2026-12-10", status: "CANCELLED" }),
      stay({ source: "BOOKING", startDate: "2026-12-06", endDate: "2026-12-12" }),
    ])).toEqual([]);
  });

  it("ne compare pas deux logements différents", () => {
    expect(findConflicts([
      stay({ propertyId: 1, startDate: "2026-12-05", endDate: "2026-12-10" }),
      stay({ propertyId: 2, source: "BOOKING", startDate: "2026-12-05", endDate: "2026-12-10" }),
    ])).toEqual([]);
  });

  it("détecte une réservation directe sur un blocage manuel", () => {
    expect(findConflicts([
      stay({ source: "BLOCK", startDate: "2026-12-01", endDate: "2026-12-31" }),
      stay({ source: "DIRECT", startDate: "2026-12-24", endDate: "2026-12-26" }),
    ])).toHaveLength(1);
  });

  it("n'alerte pas pour un blocage 'Not available' importé d'Airbnb", () => {
    expect(findConflicts([
      stay({ source: "AIRBNB", isBlock: true, startDate: "2026-12-01", endDate: "2026-12-20" }),
      stay({ source: "BOOKING", startDate: "2026-12-05", endDate: "2026-12-08" }),
    ])).toEqual([]);
  });

  it("n'alerte pas pour un écho (Booking renvoie un séjour Airbnb aux mêmes dates)", () => {
    const airbnb = stay({ source: "AIRBNB", startDate: "2026-12-05", endDate: "2026-12-10" });
    const echo = stay({ source: "BOOKING", startDate: "2026-12-05", endDate: "2026-12-10" });
    expect(findEchoIds([airbnb, echo])).toEqual(new Set([echo.id]));
    expect(findConflicts([airbnb, echo])).toEqual([]);
  });

  it("un écho d'une réservation directe n'est pas une double réservation", () => {
    const direct = stay({ source: "DIRECT", startDate: "2027-01-02", endDate: "2027-01-05" });
    const e1 = stay({ source: "BOOKING", startDate: "2027-01-02", endDate: "2027-01-05" });
    const e2 = stay({ source: "AIRBNB", isBlock: true, startDate: "2027-01-02", endDate: "2027-01-05" });
    expect(findEchoIds([direct, e1, e2])).toEqual(new Set([e1.id, e2.id]));
    expect(findConflicts([direct, e1, e2])).toEqual([]);
  });

  it("garde l'alerte si un vrai 3e séjour chevauche en plus de l'écho", () => {
    const airbnb = stay({ source: "AIRBNB", startDate: "2026-12-05", endDate: "2026-12-10" });
    const echo = stay({ source: "BOOKING", startDate: "2026-12-05", endDate: "2026-12-10" });
    const real = stay({ source: "DIRECT", startDate: "2026-12-09", endDate: "2026-12-11" });
    const c = findConflicts([airbnb, echo, real]);
    expect(c).toHaveLength(1);
    expect(new Set([c[0].a.id, c[0].b.id])).toEqual(new Set([airbnb.id, real.id]));
  });

  it("trouve tous les chevauchements sous un long séjour", () => {
    const long = stay({ source: "DIRECT", startDate: "2026-12-01", endDate: "2026-12-31" });
    const s1 = stay({ source: "AIRBNB", startDate: "2026-12-03", endDate: "2026-12-05" });
    const s2 = stay({ source: "BOOKING", startDate: "2026-12-20", endDate: "2026-12-22" });
    expect(findConflicts([long, s1, s2])).toHaveLength(2);
  });
});
