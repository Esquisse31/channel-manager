import Link from "next/link";
import { db } from "@/lib/db";
import { loadStays } from "@/lib/stays";
import { addDays, isISODate, todayISO } from "@/lib/dates";
import { toBoardProperty, toBoardStay } from "@/lib/board";
import { occupiedNights, settingsFromProperty, suggestPrices } from "@/lib/pricing";
import { Alerts, SyncButton } from "@/components/alerts";
import { Flash, PageHeader, sp, type SearchParams } from "@/components/ui";
import { PlanningBoard } from "@/components/planning/board";

const DAYS = 42;

export default async function PlanningPage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const today = todayISO();
  const start = isISODate(sp(q.d)) ? sp(q.d) : addDays(today, -3);
  const end = addDays(start, DAYS);
  const [properties, templates, { stays }] = await Promise.all([
    db.property.findMany({ orderBy: { id: "asc" } }),
    db.messageTemplate.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    loadStays({ from: addDays(start, -1), to: addDays(end, 1) }),
  ]);
  const nav = (d: string) => `/planning?d=${d}`;
  // Prix conseillés sur les nuits libres (le calcul tient compte des séjours au-delà de la période affichée).
  const { stays: forPricing } = await loadStays({ from: addDays(today, -1), to: addDays(end, 40) });
  const prices: Record<number, Record<string, number>> = {};
  for (const p of properties) {
    const map = suggestPrices(settingsFromProperty(p), occupiedNights(forPricing.filter((s) => s.propertyId === p.id)), today, start, DAYS);
    prices[p.id] = Object.fromEntries([...map.values()].map((x) => [x.date, x.price]));
  }

  return (
    <>
      <PageHeader title="Planning">
        <SyncButton returnTo={`/planning?d=${start}`} />
      </PageHeader>
      <Flash ok={sp(q.ok)} err={sp(q.err)} />
      <Alerts />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Link className="btn-secondary px-2.5" href={nav(addDays(start, -14))} aria-label="2 semaines plus tôt">‹‹</Link>
        <Link className="btn-secondary px-2.5" href={nav(addDays(start, -7))} aria-label="1 semaine plus tôt">‹</Link>
        <Link className="btn-secondary" href="/planning">Aujourd'hui</Link>
        <Link className="btn-secondary px-2.5" href={nav(addDays(start, 7))} aria-label="1 semaine plus tard">›</Link>
        <Link className="btn-secondary px-2.5" href={nav(addDays(start, 14))} aria-label="2 semaines plus tard">››</Link>
        <form action="/planning" className="ml-auto flex items-center gap-2">
          <input type="date" name="d" defaultValue={start} className="input w-auto py-1.5" aria-label="Aller à la date" />
          <button className="btn-secondary py-1.5">Aller</button>
        </form>
      </div>
      <p className="mb-3 hidden text-xs text-slate-500 sm:block">
        Astuce : cliquez sur un jour puis sur un autre dans la ligne d'un logement pour bloquer ces dates ou ajouter une réservation directe.
        Cliquez sur un séjour pour ouvrir sa fiche.
      </p>

      <p className="mb-3 text-xs text-slate-500 sm:hidden">Touchez 2 jours pour bloquer ou réserver · touchez un séjour pour l'ouvrir.</p>
      <PlanningBoard
        start={start}
        days={DAYS}
        today={today}
        properties={properties.map(toBoardProperty)}
        stays={stays.filter((s) => s.status === "CONFIRMED").map(toBoardStay)}
        templates={templates.map((t) => ({ id: t.id, name: t.name, body: t.body }))}
        prices={prices}
        basePrices={Object.fromEntries(properties.map((p) => [p.id, p.basePrice]))}
      />
    </>
  );
}
