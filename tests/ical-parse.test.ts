import { describe, expect, it } from "vitest";
import { icalDateToISO, IcalParseError, parseIcal } from "@/lib/ical/parse";
import { AIRBNB_ICS, BOOKING_ICS } from "./fixtures";

describe("parseIcal", () => {
  it("lit un flux Airbnb (dates, UID, lignes repliées, échappements)", () => {
    const events = parseIcal(AIRBNB_ICS);
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      uid: "1418fb94e984-5e7a9e3ad4f1a2b3c4d5e6f7a8b9c0d1@airbnb.com",
      start: "2026-12-05",
      end: "2026-12-10",
      summary: "Reserved",
    });
    expect(events[0].description).toBe(
      "Reservation URL: https://www.airbnb.com/hosting/reservations/details/HMABCD1234\nPhone Number (Last 4 Digits): 4821",
    );
    expect(events[1].summary).toBe("Airbnb (Not available)");
  });

  it("lit un flux Booking avec fins de ligne LF", () => {
    const events = parseIcal(BOOKING_ICS);
    expect(events).toEqual([
      { uid: "a1b2c3d4e5@booking.com", start: "2026-12-12", end: "2026-12-15", summary: "CLOSED - Not available", description: "" },
    ]);
  });

  it("refuse un contenu qui n'est pas un calendrier (ex. page de connexion HTML)", () => {
    expect(() => parseIcal("<html><body>Login</body></html>")).toThrow(IcalParseError);
  });

  it("accepte un calendrier vide", () => {
    expect(parseIcal("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n")).toEqual([]);
  });

  it("gère DTEND absent, DURATION, STATUS:CANCELLED, UID absent et VALARM imbriqué", () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT", "UID:a", "DTSTART;VALUE=DATE:20260301", "SUMMARY:Un jour", "END:VEVENT",
      "BEGIN:VEVENT", "UID:b", "DTSTART;VALUE=DATE:20260310", "DURATION:P3D", "END:VEVENT",
      "BEGIN:VEVENT", "UID:c", "DTSTART;VALUE=DATE:20260320", "DTEND;VALUE=DATE:20260322", "STATUS:CANCELLED", "END:VEVENT",
      "BEGIN:VEVENT", "DTSTART;VALUE=DATE:20260401", "DTEND;VALUE=DATE:20260403", "SUMMARY:Sans UID",
      "BEGIN:VALARM", "TRIGGER:-PT15M", "DESCRIPTION:alarme", "END:VALARM", "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const evs = parseIcal(ics);
    expect(evs.map((e) => [e.uid.startsWith("sans-uid-") ? "auto" : e.uid, e.start, e.end])).toEqual([
      ["a", "2026-03-01", "2026-03-02"],
      ["b", "2026-03-10", "2026-03-13"],
      ["auto", "2026-04-01", "2026-04-03"],
    ]);
    expect(evs[2].description).toBe(""); // la description du VALARM ne fuit pas
    // l'UID généré est stable d'une synchro à l'autre
    expect(parseIcal(ics)[2].uid).toBe(evs[2].uid);
  });

  it("corrige un DTEND antérieur ou égal au DTSTART", () => {
    const ics = "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:x\nDTSTART;VALUE=DATE:20260105\nDTEND;VALUE=DATE:20260105\nEND:VEVENT\nEND:VCALENDAR";
    expect(parseIcal(ics)[0]).toMatchObject({ start: "2026-01-05", end: "2026-01-06" });
  });
});

describe("icalDateToISO", () => {
  it("convertit les dates simples et les heures locales", () => {
    expect(icalDateToISO("20261231")).toBe("2026-12-31");
    expect(icalDateToISO("20261231T150000")).toBe("2026-12-31");
  });
  it("ramène une heure UTC au jour local (Paris)", () => {
    expect(icalDateToISO("20261231T233000Z", "Europe/Paris")).toBe("2027-01-01");
    expect(icalDateToISO("20260615T120000Z", "Europe/Paris")).toBe("2026-06-15");
  });
  it("renvoie null pour une valeur invalide", () => {
    expect(icalDateToISO("demain")).toBeNull();
  });
});
