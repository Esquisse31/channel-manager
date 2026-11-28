import { describe, expect, it } from "vitest";
import { classify, extractDetails, planReconcile, type ExistingImported } from "@/lib/reconcile";
import { parseIcal } from "@/lib/ical/parse";
import { AIRBNB_ICS } from "./fixtures";

const existing = (p: Partial<ExistingImported>): ExistingImported => ({
  id: 1, uid: "u", startDate: "2026-12-05", endDate: "2026-12-10", status: "CONFIRMED", summary: "Reserved", description: "", isBlock: false, ...p,
});

describe("classify", () => {
  it("distingue réservation et indisponibilité Airbnb", () => {
    expect(classify("AIRBNB", "Reserved").isBlock).toBe(false);
    expect(classify("AIRBNB", "Airbnb (Not available)").isBlock).toBe(true);
  });
  it("traite tout événement Booking comme une réservation", () => {
    expect(classify("BOOKING", "CLOSED - Not available").isBlock).toBe(false);
  });
});

describe("extractDetails", () => {
  it("récupère le lien et les 4 derniers chiffres du téléphone Airbnb", () => {
    expect(extractDetails("Reservation URL: https://www.airbnb.com/hosting/reservations/details/HM1\nPhone Number (Last 4 Digits): 4821")).toEqual({
      platformUrl: "https://www.airbnb.com/hosting/reservations/details/HM1",
      phoneLast4: "4821",
    });
  });
});

describe("planReconcile", () => {
  const today = "2026-11-28";
  const events = parseIcal(AIRBNB_ICS);

  it("crée les nouveaux séjours au premier import", () => {
    const plan = planReconcile("AIRBNB", [], events, today);
    expect(plan.create).toHaveLength(2);
    expect(plan.create[0]).toMatchObject({ startDate: "2026-12-05", isBlock: false, phoneLast4: "4821" });
    expect(plan.create[1].isBlock).toBe(true);
  });

  it("ne change rien si le flux est identique", () => {
    const first = planReconcile("AIRBNB", [], events, today);
    const stored = first.create.map((c, i) => existing({ ...c, id: i + 1 }));
    const second = planReconcile("AIRBNB", stored, events, today);
    expect(second).toMatchObject({ create: [], update: [], cancel: [] });
    expect(second.unchanged).toHaveLength(2);
  });

  it("met à jour un séjour dont les dates ont changé", () => {
    const uid = events[0].uid;
    const plan = planReconcile("AIRBNB", [existing({ id: 7, uid, endDate: "2026-12-09", description: events[0].description })], [events[0]], today);
    expect(plan.update).toEqual([{ id: 7, data: expect.objectContaining({ endDate: "2026-12-10", status: "CONFIRMED" }) }]);
  });

  it("annule un séjour futur qui a disparu du flux", () => {
    const plan = planReconcile("AIRBNB", [existing({ id: 3, uid: "parti", startDate: "2026-12-20", endDate: "2026-12-22" })], [], today);
    expect(plan.cancel).toEqual([3]);
  });

  it("n'annule pas un séjour passé qui a disparu du flux", () => {
    const plan = planReconcile("AIRBNB", [existing({ id: 4, uid: "vieux", startDate: "2026-10-01", endDate: "2026-10-05" })], [], today);
    expect(plan.cancel).toEqual([]);
  });

  it("annule un séjour en cours qui a disparu (départ après aujourd'hui)", () => {
    const plan = planReconcile("AIRBNB", [existing({ id: 5, uid: "encours", startDate: "2026-11-25", endDate: "2026-11-30" })], [], today);
    expect(plan.cancel).toEqual([5]);
  });

  it("réactive un séjour annulé qui réapparaît", () => {
    const uid = events[0].uid;
    const plan = planReconcile("AIRBNB", [existing({ id: 6, uid, status: "CANCELLED", description: events[0].description })], [events[0]], today);
    expect(plan.update[0]).toMatchObject({ id: 6, data: { status: "CONFIRMED" } });
  });

  it("ignore un UID en double dans le flux", () => {
    const plan = planReconcile("AIRBNB", [], [events[0], events[0]], today);
    expect(plan.create).toHaveLength(1);
  });
});
