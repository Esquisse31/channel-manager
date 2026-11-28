import { db } from "@/lib/db";
import { generateIcal } from "@/lib/ical/generate";
import { selectExportEvents } from "@/lib/export-events";
import { todayISO } from "@/lib/dates";
import type { Platform } from "@/lib/constants";

export const dynamic = "force-dynamic";

// URL publique (sans mot de passe) lue par Airbnb et Booking. Le jeton secret fait office de clé.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/i, "");
  if (token.length < 20) return new Response("Introuvable", { status: 404 });
  const property = await db.property.findFirst({
    where: { OR: [{ exportTokenAirbnb: token }, { exportTokenBooking: token }] },
  });
  if (!property) return new Response("Introuvable", { status: 404 });
  const target: Platform = property.exportTokenAirbnb === token ? "AIRBNB" : "BOOKING";

  const items = await db.reservation.findMany({ where: { propertyId: property.id, status: "CONFIRMED" } });
  const ics = generateIcal({ calendarName: property.name, events: selectExportEvents(target, items, todayISO()) });
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="calendrier.ics"`,
      "Cache-Control": "no-store, max-age=0",
      "X-Robots-Tag": "noindex",
    },
  });
}
