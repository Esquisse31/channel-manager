import Link from "next/link";
import { db } from "@/lib/db";
import { addDays, isISODate, todayISO } from "@/lib/dates";
import { createReservation } from "@/app/actions";
import { SubmitButton } from "@/components/client";
import { Flash, PageHeader, Tabs, sp, type SearchParams } from "@/components/ui";

export default async function NewReservationPage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const isBlock = sp(q.type) === "blocage";
  const properties = await db.property.findMany({ orderBy: { id: "asc" } });
  const pid = Number(sp(q.p)) || properties[0]?.id;
  const start = isISODate(sp(q.start)) ? sp(q.start) : todayISO();
  const end = isISODate(sp(q.end)) && sp(q.end) > start ? sp(q.end) : addDays(start, isBlock ? 1 : 2);
  const keep = `&p=${pid}&start=${start}`;

  return (
    <>
      <div className="mb-2 text-sm"><Link href="/calendrier" className="text-slate-500 hover:underline">← Calendrier</Link></div>
      <PageHeader title={isBlock ? "Bloquer des dates" : "Nouvelle réservation directe"} />
      <Flash ok={sp(q.ok)} err={sp(q.err)} />
      <div className="mb-4">
        <Tabs
          current={isBlock ? "b" : "d"}
          items={[
            { key: "d", label: "Réservation directe", href: `/reservations/nouvelle?type=directe${keep}` },
            { key: "b", label: "Blocage (travaux, perso…)", href: `/reservations/nouvelle?type=blocage${keep}` },
          ]}
        />
      </div>
      <form action={createReservation} className="card max-w-2xl space-y-4">
        <input type="hidden" name="source" value={isBlock ? "BLOCK" : "DIRECT"} />
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label">Logement</label>
            <select name="propertyId" defaultValue={pid} className="input">
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div><label className="label">{isBlock ? "Du (1re nuit bloquée)" : "Arrivée"}</label><input type="date" name="startDate" defaultValue={start} required className="input" /></div>
          <div><label className="label">{isBlock ? "Au (jour de retour possible)" : "Départ"}</label><input type="date" name="endDate" defaultValue={end} required className="input" /></div>
        </div>
        {isBlock ? (
          <>
            <div><label className="label">Motif (non transmis aux plateformes)</label><input name="reason" placeholder="Travaux, usage perso…" className="input" /></div>
            <div><label className="label">Notes</label><textarea name="notes" rows={2} className="input" /></div>
            <p className="text-xs text-slate-500">Exemple : bloquer du 10 au 12 rend indisponibles les nuits du 10 et du 11 ; un voyageur peut arriver le 12.</p>
          </>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className="label">Nom du voyageur</label><input name="guestName" required className="input" /></div>
              <div><label className="label">Nombre de voyageurs</label><input type="number" min={1} name="guestsCount" className="input" /></div>
              <div><label className="label">Téléphone</label><input type="tel" name="phone" className="input" /></div>
              <div><label className="label">Email</label><input type="email" name="email" className="input" /></div>
              <div><label className="label">Montant (€)</label><input inputMode="decimal" name="amount" className="input" /></div>
              <div><label className="label">Frais / commission (€)</label><input inputMode="decimal" name="commission" placeholder="0" className="input" /></div>
            </div>
            <div><label className="label">Notes</label><textarea name="notes" rows={2} className="input" /></div>
          </>
        )}
        <SubmitButton pendingText="Enregistrement…">{isBlock ? "Bloquer ces dates" : "Ajouter la réservation"}</SubmitButton>
      </form>
    </>
  );
}
