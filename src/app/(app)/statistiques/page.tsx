import Link from "next/link";
import { db } from "@/lib/db";
import { isGuestStay, loadStays, type Stay } from "@/lib/stays";
import { occupancy, revenueByMonth } from "@/lib/stats";
import { addDays, addMonths, formatDateFR, formatMonthFR, monthStart, todayISO } from "@/lib/dates";
import { eur, pct } from "@/lib/money";
import { SOURCE_LABEL, SOURCE_STYLE, type Source } from "@/lib/constants";
import { Empty, Flash, PageHeader, SourceBadge, Stat, sp, type SearchParams } from "@/components/ui";

export default async function StatsPage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const today = todayISO();
  const year = Number(sp(q.y)) || Number(today.slice(0, 4));
  const yStart = `${year}-01-01`;
  const yEnd = `${year + 1}-01-01`;
  const mStart = monthStart(today);
  const mEnd = addMonths(mStart, 1);

  const [propertyCount, { stays }] = await Promise.all([db.property.count(), loadStays({ from: addDays(yStart, -60), to: addDays(yEnd, 60) })]);

  const occMonth = occupancy(stays, propertyCount, mStart, mEnd);
  const occYear = occupancy(stays, propertyCount, yStart, yEnd);
  const months = revenueByMonth(stays, year);
  const totals = months.reduce(
    (a, m) => ({ gross: a.gross + m.total.gross, commission: a.commission + m.total.commission, net: a.net + m.total.net }),
    { gross: 0, commission: 0, net: 0 },
  );
  const sources: Source[] = ["AIRBNB", "BOOKING", "DIRECT"];
  const bySource = sources.map((s) => ({
    source: s,
    gross: months.reduce((a, m) => a + (m.bySource[s]?.gross ?? 0), 0),
    net: months.reduce((a, m) => a + (m.bySource[s]?.net ?? 0), 0),
    count: months.reduce((a, m) => a + (m.bySource[s]?.count ?? 0), 0),
  }));
  const maxGross = Math.max(1, ...months.map((m) => m.total.gross));
  const missingAmounts = stays.filter((s) => isGuestStay(s) && s.amount == null && s.startDate.startsWith(String(year)) && s.startDate <= today).length;

  return (
    <>
      <PageHeader title="Statistiques" />
      <Flash ok={sp(q.ok)} err={sp(q.err)} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={`Occupation · ${formatMonthFR(today)}`} value={pct(occMonth.rate)} sub={`${occMonth.booked} / ${occMonth.total} nuits`} />
        <Stat label={`Occupation · ${year}`} value={pct(occYear.rate)} sub={`${occYear.booked} / ${occYear.total} nuits`} />
        <Stat label={`Revenus bruts · ${year}`} value={eur(totals.gross)} sub={`Commissions : ${eur(totals.commission)}`} />
        <Stat label={`Revenus nets · ${year}`} value={eur(totals.net)} />
      </div>
      {missingAmounts > 0 && (
        <p className="mt-2 text-xs text-amber-700">
          {missingAmounts} séjour(s) passé(s) sans montant : les iCal ne transmettent pas les prix, complétez-les dans la fiche réservation.
        </p>
      )}


      <section className="card mt-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Revenus {year} par mois (date d'arrivée)</h2>
          <div className="flex items-center gap-1 text-sm">
            <Link className="btn-secondary px-2.5 py-1" href={`/statistiques?y=${year - 1}`}>‹ {year - 1}</Link>
            <Link className="btn-secondary px-2.5 py-1" href={`/statistiques?y=${year + 1}`}>{year + 1} ›</Link>
          </div>
        </div>
        <div className="flex h-40 items-end gap-1.5" role="img" aria-label="Revenus bruts par mois et par plateforme">
          {months.map((m) => (
            <div key={m.month} className="flex h-full flex-1 flex-col justify-end" title={`${formatMonthFR(m.month)} : ${eur(m.total.gross)}`}>
              <div className="flex flex-col-reverse overflow-hidden rounded-t" style={{ height: `${(m.total.gross / maxGross) * 100}%` }}>
                {sources.map((s) => {
                  const g = m.bySource[s]?.gross ?? 0;
                  return g ? <div key={s} className={SOURCE_STYLE[s].dot} style={{ height: `${(g / m.total.gross) * 100}%` }} /> : null;
                })}
              </div>
              <div className="mt-1 text-center text-[10px] text-slate-500">{formatMonthFR(m.month).slice(0, 3)}</div>
            </div>
          ))}
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-xs text-slate-500">
              <tr>
                <th className="py-1.5 font-medium">Mois</th>
                <th className="hidden py-1.5 text-right font-medium sm:table-cell">Séjours</th>
                <th className="hidden py-1.5 text-right font-medium sm:table-cell">Nuits</th>
                <th className="py-1.5 text-right font-medium">Brut</th>
                <th className="py-1.5 text-right font-medium">Comm.</th>
                <th className="py-1.5 text-right font-medium">Net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {months.map((m) => (
                <tr key={m.month} className={m.month === mStart ? "bg-slate-50 font-medium" : ""}>
                  <td className="py-1.5"><span className="sm:hidden">{formatMonthFR(m.month).slice(0, 4)}.</span><span className="hidden sm:inline">{formatMonthFR(m.month)}</span></td>
                  <td className="hidden py-1.5 text-right sm:table-cell">{m.total.count || "—"}</td>
                  <td className="hidden py-1.5 text-right sm:table-cell">{m.total.nights || "—"}</td>
                  <td className="py-1.5 text-right">{m.total.gross ? eur(m.total.gross) : "—"}</td>
                  <td className="py-1.5 text-right">{m.total.commission ? eur(m.total.commission) : "—"}</td>
                  <td className="py-1.5 text-right">{m.total.net ? eur(m.total.net) : "—"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 font-semibold">
              <tr>
                <td className="py-1.5">Total</td>
                <td colSpan={2} className="hidden sm:table-cell" />
                <td className="py-1.5 text-right">{eur(totals.gross)}</td>
                <td className="py-1.5 text-right">{eur(totals.commission)}</td>
                <td className="py-1.5 text-right">{eur(totals.net)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <h3 className="mb-2 mt-6 text-sm font-semibold">Par plateforme</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          {bySource.map((b) => (
            <div key={b.source} className="rounded-lg border border-slate-200 p-3">
              <SourceBadge source={b.source} />
              <div className="mt-2 text-lg font-semibold tabular-nums">{eur(b.net)} <span className="text-xs font-normal text-slate-500">net</span></div>
              <div className="text-xs text-slate-500">{eur(b.gross)} brut · {b.count} séjour(s)</div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
