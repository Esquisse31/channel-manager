import Link from "next/link";
import { db } from "@/lib/db";
import { isGuestStay, loadStays } from "@/lib/stays";
import { addDays, diffDays, formatDateFR, todayISO } from "@/lib/dates";
import { eur } from "@/lib/money";
import { toggleCleaning } from "@/app/actions";
import { SubmitButton } from "@/components/client";
import { Empty, Flash, PageHeader, SourceBadge, Tabs, sp, type SearchParams } from "@/components/ui";

export default async function CleaningPage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const view = sp(q.v) === "fait" ? "fait" : "afaire";
  const today = todayISO();
  const from = addDays(today, view === "fait" ? -60 : -3);
  const to = addDays(today, 90);
  const { stays } = await loadStays({ from: addDays(from, -1), to: addDays(to, 60) });
  const guests = stays.filter(isGuestStay);
  const cleanings = await db.cleaning.findMany({ where: { reservationId: { in: guests.map((g) => g.id) } } });
  const byRes = new Map(cleanings.map((c) => [c.reservationId, c]));

  const tasks = guests
    .filter((s) => s.endDate >= from && s.endDate <= to)
    .map((s) => {
      const c = byRes.get(s.id);
      const date = c?.date ?? s.endDate;
      // Prochaine arrivée dans le même logement à partir du départ.
      const nextStay = guests
        .filter((o) => o.propertyId === s.propertyId && o.id !== s.id && o.startDate >= s.endDate)
        .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
      return { s, c, date, done: c?.status === "DONE", nextStay };
    })
    .filter((t) => (view === "fait" ? t.done : !t.done))
    .sort((a, b) => (view === "fait" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));

  return (
    <>
      <PageHeader title="Planning des ménages" />
      <Flash ok={sp(q.ok)} err={sp(q.err)} />
      <div className="mb-4">
        <Tabs current={view} items={[{ key: "afaire", label: "À faire", href: "/menages" }, { key: "fait", label: "Faits", href: "/menages?v=fait" }]} />
      </div>
      {tasks.length === 0 ? (
        <Empty>{view === "fait" ? "Aucun ménage marqué comme fait." : "Aucun ménage à prévoir dans les 90 prochains jours."}</Empty>
      ) : (
        <ul className="space-y-2">
          {tasks.map(({ s, c, date, done, nextStay }) => {
            const late = !done && date < today;
            const sameDay = nextStay && nextStay.startDate === date;
            const gap = nextStay ? diffDays(date, nextStay.startDate) : null;
            return (
              <li key={s.id} className={`card flex flex-wrap items-center gap-3 p-3 ${late ? "border-red-300 bg-red-50" : ""}`}>
                <div className="w-24 shrink-0 sm:w-28">
                  <div className="font-semibold">{formatDateFR(date, false)}</div>
                  <div className="text-xs text-slate-500">après {s.property.checkOutTime}</div>
                </div>
                <div className="min-w-0 flex-1 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{s.property.name}</span>
                    <SourceBadge source={s.source} />
                    {late && <span className="chip bg-red-600 text-white">En retard</span>}
                  </div>
                  <div className="text-slate-600">
                    Départ de <Link className="underline" href={`/reservations/${s.id}`}>{s.guestName || "voyageur"}</Link>
                    {sameDay ? (
                      <strong className="text-amber-700"> · arrivée le jour même à {s.property.checkInTime} !</strong>
                    ) : nextStay ? (
                      <> · prochaine arrivée {formatDateFR(nextStay.startDate, false)} ({gap} j)</>
                    ) : (
                      <> · pas d'arrivée prévue ensuite</>
                    )}
                  </div>
                  {(c?.assignee || c?.notes) && <div className="text-xs text-slate-500">{[c?.assignee, c?.notes].filter(Boolean).join(" · ")}</div>}
                  {s.property.cleaningFee > 0 && <div className="text-xs text-slate-500">Forfait : {eur(s.property.cleaningFee)}</div>}
                </div>
                <form action={toggleCleaning}>
                  <input type="hidden" name="reservationId" value={s.id} />
                  <input type="hidden" name="done" value={done ? "0" : "1"} />
                  <input type="hidden" name="returnTo" value={view === "fait" ? "/menages?v=fait" : "/menages"} />
                  <SubmitButton className={done ? "btn-secondary" : "btn-primary"}>{done ? "Remettre à faire" : "✓ Fait"}</SubmitButton>
                </form>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 text-xs text-slate-500">Pour changer la date, l'intervenant ou ajouter une note, ouvrez la fiche de la réservation.</p>
    </>
  );
}
