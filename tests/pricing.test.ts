import { describe, expect, it } from "vitest";
import { occupiedNights, priceRanges, suggestPrices, type PricingSettings } from "@/lib/pricing";

const base: PricingSettings = {
  basePrice: 110, minPrice: 70, maxPrice: 170, weekendPct: 15, monthPcts: Array(12).fill(0),
  lastMinuteDays: 14, lastMinutePct: 20, orphanPct: 10, targetOccupancy: 75, events: [],
};
const today = "2026-03-02"; // lundi

describe("suggestPrices", () => {
  it("prix de base en semaine, loin dans le temps", () => {
    const p = suggestPrices(base, new Set(), today, "2026-04-07", 1).get("2026-04-07")!; // mardi
    expect(p.price).toBe(110);
  });

  it("majore les nuits du vendredi et du samedi", () => {
    const p = suggestPrices(base, new Set(), today, "2026-04-10", 2);
    expect(p.get("2026-04-10")!.price).toBe(127); // vendredi : 110 × 1,15 = 126,5
    expect(p.get("2026-04-11")!.price).toBe(127);
  });

  it("applique la saison et les événements", () => {
    const s = { ...base, monthPcts: [0, 0, 0, 0, 0, 0, 30, 0, 0, 0, 0, 0], events: [{ start: "2026-07-14", end: "2026-07-15", pct: 20, label: "14 juillet" }] };
    const p = suggestPrices(s, new Set(), today, "2026-07-14", 1).get("2026-07-14")!; // mardi
    expect(p.price).toBe(170); // 110 × 1,3 × 1,2 = 171,6 → plafonné
    expect(p.atCeiling).toBe(true);
    expect(p.reasons.join()).toContain("14 juillet");
  });

  it("baisse à la dernière minute sans jamais passer sous le plancher", () => {
    const s = { ...base, basePrice: 80, lastMinutePct: 40 };
    const p = suggestPrices(s, new Set(), today, today, 1).get(today)!;
    expect(p.price).toBe(70);
    expect(p.atFloor).toBe(true);
  });

  it("la baisse dernière minute est progressive", () => {
    const p = suggestPrices(base, new Set(), today, "2026-03-03", 1).get("2026-03-03")!; // dans 1 jour
    // mois de mars vide et proche : −5 % ; dernière minute 20 % × (1 − 1/14) ≈ 18,6 %
    // 110 × 0,95 × 0,814 ≈ 85
    expect(p.price).toBe(85);
    expect(p.reasons.some((r) => r.startsWith("Dernière minute"))).toBe(true);
  });

  it("repère un trou de 1 ou 2 nuits entre deux séjours", () => {
    const occ = occupiedNights([
      { startDate: "2026-05-01", endDate: "2026-05-05", status: "CONFIRMED" },
      { startDate: "2026-05-06", endDate: "2026-05-09", status: "CONFIRMED" },
    ]);
    const p = suggestPrices({ ...base, weekendPct: 0 }, occ, today, "2026-05-01", 10);
    expect(p.has("2026-05-02")).toBe(false); // occupé : pas de prix
    expect(p.get("2026-05-05")).toMatchObject({ orphan: true, price: 99 });
    expect(p.get("2026-05-09")!.orphan).toBe(false);
  });

  it("monte un peu quand le mois est déjà bien rempli", () => {
    const occ = occupiedNights([{ startDate: "2026-06-01", endDate: "2026-06-28", status: "CONFIRMED" }]);
    const p = suggestPrices({ ...base, weekendPct: 0 }, occ, today, "2026-06-29", 1).get("2026-06-29")!;
    expect(p.price).toBe(116); // 110 × 1,05 = 115,5
  });

  it("ne calcule rien pour le passé", () => {
    expect(suggestPrices(base, new Set(), today, "2026-02-25", 3).size).toBe(0);
  });
});

describe("priceRanges", () => {
  it("regroupe les nuits consécutives au même prix", () => {
    const p = suggestPrices(base, new Set(), today, "2026-04-06", 7); // lun → dim
    expect(priceRanges([...p.values()]).map((r) => [r.first, r.last, r.price])).toEqual([
      ["2026-04-06", "2026-04-09", 110],
      ["2026-04-10", "2026-04-11", 127],
      ["2026-04-12", "2026-04-12", 110],
    ]);
  });
});
