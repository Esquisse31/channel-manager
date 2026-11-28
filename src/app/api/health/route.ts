import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// Point de "réveil" public : cron-job.org l'appelle toutes les 10 minutes pour que
// l'hébergement gratuit ne mette pas l'application en veille. Ne révèle aucune donnée.
export async function GET() {
  try {
    await db.property.count();
    return Response.json({ ok: true, at: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
