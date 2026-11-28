import { describe, expect, it } from "vitest";
import { foldLine, generateIcal } from "@/lib/ical/generate";
import { parseIcal } from "@/lib/ical/parse";

describe("generateIcal", () => {
  const now = new Date("2026-11-28T10:00:00Z");
  const ics = generateIcal({
    calendarName: "Studio, Paris; centre",
    now,
    events: [
      { uid: "cm-1@channel-manager", start: "2026-12-05", end: "2026-12-10", summary: "Réservé" },
      { uid: "cm-2@channel-manager", start: "2026-12-31", end: "2027-01-02", summary: "Indisponible" },
    ],
  });

  it("produit un calendrier conforme (CRLF, dates jour entier, champs obligatoires)", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).not.toMatch(/[^\r]\n/);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261205\r\nDTEND;VALUE=DATE:20261210");
    expect(ics).toContain("DTSTAMP:20261128T100000Z");
    expect(ics).toContain("X-WR-CALNAME:Studio\\, Paris\; centre");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });

  it("se relit à l'identique (aller-retour export → import)", () => {
    expect(parseIcal(ics)).toEqual([
      { uid: "cm-1@channel-manager", start: "2026-12-05", end: "2026-12-10", summary: "Réservé", description: "" },
      { uid: "cm-2@channel-manager", start: "2026-12-31", end: "2027-01-02", summary: "Indisponible", description: "" },
    ]);
  });

  it("produit un calendrier valide même sans événement", () => {
    const empty = generateIcal({ calendarName: "Vide", events: [], now });
    expect(empty).not.toContain("BEGIN:VEVENT");
    expect(parseIcal(empty)).toEqual([]);
  });
});

describe("foldLine", () => {
  it("replie les lignes à 75 octets, accents compris", () => {
    const line = "SUMMARY:" + "é".repeat(60);
    const folded = foldLine(line);
    for (const part of folded.split("\r\n")) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, "")).toBe(line);
  });
  it("ne touche pas aux lignes courtes", () => {
    expect(foldLine("SUMMARY:court")).toBe("SUMMARY:court");
  });
});
