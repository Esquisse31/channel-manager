import { describe, expect, it } from "vitest";
import { occupancy, revenueByMonth } from "@/lib/stats";
import type { Stay } from "@/lib/stays";

const prop = { id: 1, airbnbCommission: 15, bookingCommission: 17 } as Stay["property"];
const stay = (p: Partial<Stay>): Stay =>
  ({ id: 1, propertyId: 1, source: "AIRBNB", isBlock: false, status: "CONFIRMED", countable: true, nights: 0, amount: null, commission: null, property: prop, ...p }) as Stay;

describe("occupancy", () => {
  it("compte les nuits dans la période, sans doubler une double réservation", () => {
    const stays = [
      stay({ id: 1, startDate: "2026-11-28", endDate: "2026-12-03" }), // nuits du 1er et du 2 en décembre
      stay({ id: 2, source: "BOOKING", startDate: "2026-12-02", endDate: "2026-12-04" }), // nuits du 2 (déjà comptée) et du 3
      stay({ id: 3, source: "BLOCK", startDate: "2026-12-10", endDate: "2026-12-20" }), // blocage : non compté
    ];
    const o = occupancy(stays, 1, "2026-12-01", "2027-01-01");
    expect(o).toMatchObject({ booked: 3, total: 31 });
  });
});

describe("revenueByMonth", () => {
  it("calcule brut, commission (saisie ou taux par défaut) et net par mois d'arrivée", () => {
    const months = revenueByMonth(
      [
        stay({ id: 1, startDate: "2026-12-01", endDate: "2026-12-05", nights: 4, amount: 400 }), // 15 % → 60
        stay({ id: 2, source: "BOOKING", startDate: "2026-12-10", endDate: "2026-12-12", nights: 2, amount: 200, commission: 30 }),
        stay({ id: 3, source: "DIRECT", startDate: "2026-11-30", endDate: "2026-12-02", nights: 2, amount: 150 }),
      ],
      2026,
    );
    expect(months[11].total).toEqual({ gross: 600, commission: 90, net: 510, count: 2, nights: 6 });
    expect(months[11].bySource.AIRBNB).toMatchObject({ commission: 60, net: 340 });
    expect(months[10].total).toMatchObject({ gross: 150, commission: 0, net: 150 });
  });
});
