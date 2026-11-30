import Link from "next/link";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { loadStays } from "@/lib/stays";
import { addDays, addMonths, diffDays, formatMonthFR, isISODate, maxDate, monthStart, todayISO, weekdayMon0 } from "@/lib/dates";
import { toBoardProperty, toBoardStay } from "@/lib/board";
import { occupiedNights, settingsFromProperty, suggestPrices } from "@/lib/pricing";
import { Alerts, SyncButton } from "@/components/alerts";
import { Flash, sp, type SearchParams } from "@/components/ui";
import { PlanningBoard } from "@/components/planning/board";
import { ViewToggle } from "@/components/planning/view-toggle";

const FRISE_DAYS = 42;

export default async function PlanningPage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const today = todayISO();
  const saved = (await cookies()).get("cm_view")?.value;
  const view: "mois" | "frise" = sp(q.v) === "frise" || sp(q.v) === "mois" ? (sp(q.v) as "mois" | "frise") : saved === "frise" ? "frise" : "mois";

  const properties = await db.property.findMany({ orderBy: { id: "asc" } });
  const templates = await db.messageTemplate.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
  const pid = Number(sp(q.p)) || properties[0]?.id || 0;

  // Période affichée
  const m = sp(q.m);
  const month = /^\d{4}-\d{2}$/.test(m) ? `${m}-01` : monthStart(isISODate(sp(q.d)) ? sp(q.d) : today);
  const nextMonth = addMonths(month, 1);
  const friseStart = isISODate(sp(q.d)) ? sp(q.d) : addDays(today, -3);
  const from = view === "mois" ? addDays(month, -weekdayMon0(month)) : friseStart;
  const days = view === "mois" ? Math.ceil((weekdayMon0(month) + diffDays(month, nextMonth)) / 7) * 7 : FRISE_DAYS;
  const to = addDays(from, days);

  const { stays } = await loadStays({ from: addDays(from, -1), to: addDays(to, 40) });
  const prices: Record<number, Record<string, number>> = {};
  for (const p of properties) {
    const map = suggestPrices(settingsFromProperty(p), occupiedNights(stays.filter((s) => s.propertyId === p.id)), today, maxDate(from, today), days);
    prices[p.id] = Object.fromEntries([...map.values()].map((x) => [x.date, x.price]));
  }

  const link = (params: Record<string, string>) => {
    const u = new URLSearchParams({ v: view, ...(properties.length > 1 ? { p: String(pid) } : {}), ...params });
    return `/planning?${u}`;
  };
  const prev = view === "mois" ? link({ m: addMonths(month, -1).slice(0, 7) }) : link({ d: addDays(friseStart, -14) });
  const next = view === "mois" ? link({ m: nextMonth.slice(0, 7) }) : link({ d: addDays(friseStart, 14) });
  const title = view === "mois" ? formatMonthFR(month) : `${formatMonthFR(friseStart)}`;

  return (
    <>
      {/* Barre d'outils */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-xl font-semibold tracking-tight sm:text-2xl">Planning</h1>
        <ViewToggle current={view} hrefs={{ mois: link({ v: "mois", m: month.slice(0, 7) }), frise: link({ v: "frise", d: maxDate(addDays(month, -3), addDays(today, -3)) }) }} />
        <SyncButton returnTo={view === "mois" ? link({ m: month.slice(0, 7) }) : link({ d: friseStart })} />
      </div>
      <Flash ok={sp(q.ok)} err={sp(q.err)} />
      <Alerts />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-lg border border-slate-200 bg-white shadow-sm">
          <Link href={prev} className="rounded-l-lg px-3 py-2 text-slate-600 hover:bg-slate-50" aria-label="Précédent">‹</Link>
          <span className="min-w-36 border-x border-slate-200 px-3 py-2 text-center text-sm font-semibold sm:min-w-44">{title}</span>
          <Link href={next} className="rounded-r-lg px-3 py-2 text-slate-600 hover:bg-slate-50" aria-label="Suivant">›</Link>
        </div>
        <Link href={link({})} className="btn-secondary py-2">Aujourd'hui</Link>
        {view === "mois" && properties.length > 1 && (
          <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            {properties.map((p) => (
              <Link
                key={p.id}
                href={`/planning?${new URLSearchParams({ v: "mois", p: String(p.id), m: month.slice(0, 7) })}`}
                className={`rounded-md px-3 py-1.5 text-sm ${p.id === pid ? "bg-white font-semibold shadow-sm" : "text-slate-600"}`}
              >
                {p.name}
              </Link>
            ))}
          </div>
        )}
        {view === "frise" && (
          <form action="/planning" className="flex items-center gap-2">
            <input type="hidden" name="v" value="frise" />
            <input type="date" name="d" defaultValue={friseStart} className="input w-auto py-1.5" aria-label="Aller à la date" />
            <button className="btn-secondary py-1.5">Aller</button>
          </form>
        )}
      </div>

      <p className="mb-3 text-xs text-slate-500">
        <span className="hidden sm:inline">Cliquez sur un jour puis sur la dernière nuit pour bloquer ou ajouter une réservation directe. Cliquez sur un séjour pour ouvrir sa fiche. Les petits montants sur les jours libres sont les prix conseillés.</span>
        <span className="sm:hidden">Touchez 2 jours pour bloquer ou réserver · touchez un séjour pour l'ouvrir.</span>
      </p>

      <PlanningBoard
        view={view}
        month={month}
        pid={pid}
        start={friseStart}
        days={FRISE_DAYS}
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
