import { checkInboundEmailKey } from "@/lib/auth";
import { receiveEmail } from "@/lib/inbound";

export const dynamic = "force-dynamic";

// Reçoit les e-mails Airbnb / Booking envoyés par le script installé dans Gmail.
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, error: "JSON invalide" }, { status: 400 });
  }
  if (!(await checkInboundEmailKey(String(body.key ?? "")))) {
    return Response.json({ ok: false, error: "Clé invalide" }, { status: 401 });
  }
  const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : "");
  if (!str("messageId")) return Response.json({ ok: false, error: "messageId manquant" }, { status: 400 });
  const r = await receiveEmail({ messageId: str("messageId"), from: str("from"), subject: str("subject"), date: str("date"), body: str("body") });
  return Response.json({ ok: true, ...r });
}
