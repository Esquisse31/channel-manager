import { describe, expect, it } from "vitest";
import { frenchDayMonth, parseAirbnbEmail, parseEuro } from "@/lib/email-parse";

// Exemple réel anonymisé (texte brut d'un e-mail "Réservation confirmée" d'Airbnb).
const SUBJECT = "Réservation confirmée : Jeanne Martin arrive le 27 nov.";
const BODY = `Airbnb
Nouvelle réservation confirmée ! Jeanne arrivera le 27 nov.
Envoyez un message pour confirmer les détails de l'entrée dans les lieux ou pour souhaiter la bienvenue à Jeanne.
Jeanne Martin
Identité vérifiée · 2 commentaires
Toulouse, France
Bonsoir
Envoyer un message à Jeanne
Logement Cosy - Wifi - Netflix
Logement entier
Arrivée

ven. 27 nov.

20:00

Départ

dim. 29 nov.

11:00

Voyageurs
2 adultes

Plus d'informations concernant les voyageurs
Code de confirmation
HMPZ3JBBH8

Voir le récapitulatif
Le voyageur a payé
75,00 € x 2 nuits

150,00 €

Frais de ménage pour les séjours courte durée

20,00 €

Frais de service voyageur

0,00 €

Taxes

10,80 €

Total (EUR)
180,80 €
Versement de l'hôte
Frais de chambre pour 2 nuits

150,00 €

Frais de ménage pour les séjours courte durée

20,00 €

Frais de service hôte (15,5 % + TVA)

-31,62 €

Vous gagnez
138,38 €
Pour en savoir plus sur vos obligations sociales et fiscales, rendez vous sur nos pages "Hôtes responsables".`;

describe("parseEuro", () => {
  it("lit les montants français", () => {
    expect(parseEuro("150,00 €")).toBe(150);
    expect(parseEuro("-31,62 €")).toBe(-31.62);
    expect(parseEuro("1 234,50 €")).toBe(1234.5);
    expect(parseEuro("12 €")).toBe(12);
    expect(parseEuro("rien")).toBeNull();
  });
});

describe("frenchDayMonth", () => {
  it("devine l'année à partir de la date de l'e-mail", () => {
    expect(frenchDayMonth("ven. 27 nov.", new Date("2026-11-27T18:09:00Z"))).toBe("2026-11-27");
    expect(frenchDayMonth("sam. 3 janv.", new Date("2026-11-27T18:09:00Z"))).toBe("2027-01-03");
    expect(frenchDayMonth("lun. 14 juil.", new Date("2026-11-27T18:09:00Z"))).toBe("2027-07-14");
    expect(frenchDayMonth("27 nov. 2025", new Date("2026-11-27T18:09:00Z"))).toBe("2025-11-27");
  });
});

describe("parseAirbnbEmail", () => {
  it("extrait toutes les informations d'une confirmation", () => {
    expect(parseAirbnbEmail(SUBJECT, BODY, new Date("2026-11-27T18:09:00Z"))).toEqual({
      platform: "AIRBNB",
      kind: "CONFIRMED",
      code: "HMPZ3JBBH8",
      guestName: "Jeanne Martin",
      startDate: "2026-11-27",
      endDate: "2026-11-29",
      guests: 2,
      amount: 170,
      commission: 31.62,
      net: 138.38,
    });
  });

  it("compte adultes et enfants, pas les bébés", () => {
    const body = BODY.replace("2 adultes", "2 adultes, 1 enfant, 1 bébé");
    expect(parseAirbnbEmail(SUBJECT, body, new Date("2026-11-27T18:09:00Z"))!.guests).toBe(3);
  });

  it("gère un séjour à cheval sur deux années", () => {
    const body = BODY.replace("ven. 27 nov.", "mer. 30 déc.").replace("dim. 29 nov.", "sam. 2 janv.");
    const r = parseAirbnbEmail(SUBJECT, body, new Date("2026-11-27T18:09:00Z"))!;
    expect([r.startDate, r.endDate]).toEqual(["2026-12-30", "2027-01-02"]);
  });

  it("ignore les e-mails Airbnb qui ne sont pas des réservations", () => {
    expect(parseAirbnbEmail("Nouveau message de Jeanne", "Bonjour", new Date())).toBeNull();
  });
});

import { fillFromEmail, matchReservation, type Candidate } from "@/lib/email-apply";

describe("rapprochement e-mail ↔ réservation", () => {
  const parsed = parseAirbnbEmail(SUBJECT, BODY, new Date("2026-11-27T18:09:00Z"))!;
  const base: Candidate = {
    id: 1, source: "AIRBNB", status: "CONFIRMED", startDate: "2026-11-27", endDate: "2026-11-29",
    platformUrl: "", guestName: "", guestsCount: null, amount: null, commission: null,
  };

  it("retrouve la réservation par son code de confirmation", () => {
    const c = [{ ...base, id: 7, startDate: "2026-12-01", platformUrl: "https://www.airbnb.com/hosting/reservations/details/HMPZ3JBBH8" }];
    expect(matchReservation(parsed, c)?.id).toBe(7);
  });

  it("sinon par les dates exactes, sur la même plateforme", () => {
    expect(matchReservation(parsed, [{ ...base, id: 2, source: "BOOKING" }, { ...base, id: 3 }])?.id).toBe(3);
    expect(matchReservation(parsed, [{ ...base, endDate: "2026-11-30" }])).toBeNull();
  });

  it("remplit les champs vides sans écraser une saisie manuelle", () => {
    expect(fillFromEmail(base, parsed)).toEqual({ guestName: "Jeanne Martin", guestsCount: 2, amount: 170, commission: 31.62 });
    expect(fillFromEmail({ ...base, guestName: "J. Martin", amount: 165 }, parsed)).toEqual({ guestsCount: 2, commission: 31.62 });
  });
});

import { parseBookingEmail } from "@/lib/email-parse";

describe("e-mails Booking", () => {
  const subject = "Booking.com - Nouvelle réservation de dernière minute (6596055036, samedi 8 novembre 2025)";
  const body = "Booking confirmation — 6596055036\nhttps://admin.booking.com/hotel/hoteladmin/extranet_ng/manage/booking.html?res_id=6596055036&hotel_id=1&lang=fr&from_confirmation_email=1\nCordialement";

  it("extrait le numéro, la date d'arrivée et le lien Extranet", () => {
    expect(parseBookingEmail(subject, body)).toMatchObject({
      platform: "BOOKING",
      kind: "CONFIRMED",
      code: "6596055036",
      startDate: "2025-11-08",
      endDate: null,
      link: "https://admin.booking.com/hotel/hoteladmin/extranet_ng/manage/booking.html?res_id=6596055036&hotel_id=1&lang=fr&from_confirmation_email=1",
    });
  });

  it("rattache à la réservation Booking qui arrive ce jour-là et ajoute n° + lien", () => {
    const p = parseBookingEmail(subject, body)!;
    const c: Candidate = { id: 9, source: "BOOKING", status: "CONFIRMED", startDate: "2025-11-08", endDate: "2025-11-10", platformUrl: "", guestName: "", guestsCount: null, amount: null, commission: null, notes: "" };
    expect(matchReservation(p, [c])?.id).toBe(9);
    expect(fillFromEmail(c, p)).toEqual({ platformUrl: p.link, notes: "Réservation Booking n° 6596055036" });
  });

  it("ignore les autres e-mails Booking", () => {
    expect(parseBookingEmail("Votre facture Booking.com", "")).toBeNull();
  });
});

describe("variantes de mise en page Gmail", () => {
  const ref = new Date("2026-11-27T18:09:00Z");
  it("dates côte à côte dans un tableau", () => {
    const body = BODY.replace(/Arrivée[\s\S]*?Voyageurs/, "Arrivée Départ\nven. 27 nov. dim. 29 nov.\n20:00 11:00\nVoyageurs");
    const r = parseAirbnbEmail(SUBJECT, body, ref)!;
    expect([r.startDate, r.endDate]).toEqual(["2026-11-27", "2026-11-29"]);
  });
  it("secours : titre + nombre de nuits", () => {
    const body = BODY.replace(/Arrivée[\s\S]*?Voyageurs/, "Voyageurs");
    const r = parseAirbnbEmail(SUBJECT, body, ref)!;
    expect([r.startDate, r.endDate]).toEqual(["2026-11-27", "2026-11-29"]);
  });
  it("tout en majuscules et avec astérisques", () => {
    const body = BODY.replace("Arrivée", "*ARRIVÉE*").replace("Départ", "*DÉPART*");
    const r = parseAirbnbEmail(SUBJECT, body, ref)!;
    expect([r.startDate, r.endDate]).toEqual(["2026-11-27", "2026-11-29"]);
  });
});
