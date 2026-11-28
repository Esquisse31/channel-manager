import Link from "next/link";
import { db } from "@/lib/db";
import { loadStays, type Stay } from "@/lib/stays";
import { addDays, addMonths, diffDays, formatDateFR, formatMonthFR, monthStart, todayISO, weekdayMon0 } from "@/lib/dates";
import { SOURCE_LABEL, SOURCE_STYLE, type Source } from "@/lib/constants";
import { Alerts, SyncButton } from "@/components/alerts";
import { Flash, PageHeader, SourceBadge, sp, type SearchParams } from "@/components/ui";
import { AutoSubmitSelect } from "@/components/client";

const WEEKDAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

function barClass(s: Stay) {
  if (s.conflict) return "bg-red-500 text-white ring-2 ring-red-700";
  if (s.importedBlock || s.echo) return "bg-slate-100 text-slate-500 border border-dashed border-slate-300";
  const st = SOURCE_STYLE[s.source as Source];
  return `${st.dot} text-white`;
}

function label(s: Stay) {
  if (s.source === "BLOCK") return s.summary || "Bloqué";
  if (s.importedBlock) return "Indispo. Airbnb";
  if (s.echo) return "Écho";
  return s.guestName || SOURCE_LABEL[s.source as Source];
}

export default async function CalendarPage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const today = todayISO();
  const m = sp(q.m);
  const month = /^\d{4}-\d{2}$/.test(m) ? `${m}-01` : monthStart(today);
  const next = addMonths(month, 1);
  const properties = await db.property.findMany({ orderBy: { id: "asc" } });
  const pid = Number(sp(q.p)) || 0;
  const shown = pid ? properties.filter((p) => p.id === pid) : properties;

  const gridStart = addDays(month, -weekdayMon0(month));
  const weeks = Math.ceil((weekdayMon0(month) + diffDays(month, next)) / 7);
  const gridEnd = addDays(gridStart, weeks * 7);
  const { stays } = await loadStays({ from: gridStart, to: gridEnd });

  const qs = (mm: string) => `?m=${mm.slice(0, 7)}${pid ? `&p=${pid}` : ""}`;

  return (
    <>
      <PageHeader title="Calendrier">
        <SyncButton returnTo={`/calendrier${qs(month)}`} />
        <Link className="btn-secondary" href={`/reservations/nouvelle?type=blocage${pid ? `&p=${pid}` : ""}`}>Bloquer des dates</Link>
        <Link className="btn-primary" href={`/reservations/nouvelle?type=directe${pid ? `&p=${pid}` : ""}`}>+ Réservation directe</Link>
      </PageHeader>
      <Flash ok={sp(q.ok)} err={sp(q.err)} />
      <Alerts />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Link className="btn-secondary px-2.5" href={`/calendrier${qs(addMonths(month, -1))}`} aria-label="Mois précédent">‹</Link>
          <div className="min-w-40 text-center font-semibold">{formatMonthFR(month)}</div>
          <Link className="btn-secondary px-2.5" href={`/calendrier${qs(next)}`} aria-label="Mois suivant">›</Link>
          <Link className="btn ml-1 text-slate-600 hover:bg-slate-100" href={`/calendrier${qs(today)}`}>Aujourd'hui</Link>
        </div>
        {properties.length > 1 && (
          <form className="flex items-center gap-2">
            <input type="hidden" name="m" value={month.slice(0, 7)} />
            <AutoSubmitSelect name="p" defaultValue={String(pid)} className="input w-auto">
              <option value="0">Tous les logements</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </AutoSubmitSelect>
          </form>
        )}
      </div>

      <Legend />

      {shown.map((p) => {
        const mine = stays.filter((s) => s.propertyId === p.id);
        return (
          <section key={p.id} className="mb-8">
            {shown.length > 1 && <h2 className="mb-2 font-semibold">{p.name}</h2>}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-[11px] font-medium uppercase text-slate-500">
                {WEEKDAYS.map((d) => <div key={d} className="py-1.5">{d}</div>)}
              </div>
              {Array.from({ length: weeks }, (_, w) => {
                const ws = addDays(gridStart, w * 7);
                const we = addDays(ws, 7);
                const weekStays = mine.filter((s) => s.startDate < we && s.endDate > ws);
                // Une ligne par séjour, placée pour éviter les superpositions.
                const lanes: Stay[][] = [];
                for (const s of weekStays) {
                  const lane = lanes.find((l) => l.every((o) => o.endDate <= s.startDate || o.startDate >= s.endDate));
                  if (lane) lane.push(s);
                  else lanes.push([s]);
                }
                return (
                  <div key={ws} className="relative border-b border-slate-100 last:border-0">
                    <div className="grid grid-cols-7">
                      {Array.from({ length: 7 }, (_, d) => {
                        const day = addDays(ws, d);
                        const inMonth = day >= month && day < next;
                        return (
                          <Link
                            key={day}
                            href={`/reservations/nouvelle?type=directe&p=${p.id}&start=${day}`}
                            title="Ajouter une réservation ou un blocage à partir de ce jour"
                            className={`border-r border-slate-100 px-1.5 pt-1 text-xs last:border-0 hover:bg-slate-50 ${inMonth ? "" : "bg-slate-50/60 text-slate-300"}`}
                            style={{ minHeight: `${Math.max(64, 28 + lanes.length * 24)}px` }}
                          >
                            <span className={day === today ? "inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 font-semibold text-white" : ""}>
                              {Number(day.slice(8))}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                    <div className="pointer-events-none absolute inset-x-0 top-7">
                      {lanes.map((lane, li) => (
                        <div key={li} className="relative h-6">
                          {lane.map((s) => {
                            // Barre du milieu du jour d'arrivée au milieu du jour de départ.
                            const startCol = Math.max(0, diffDays(ws, s.startDate)) + (s.startDate >= ws ? 0.5 : 0);
                            const endCol = Math.min(7, diffDays(ws, s.endDate) + 0.5);
                            const left = (startCol / 7) * 100;
                            const width = ((endCol - startCol) / 7) * 100;
                            return (
                              <Link
                                key={s.id}
                                href={`/reservations/${s.id}`}
                                title={`${label(s)} · ${formatDateFR(s.startDate)} → ${formatDateFR(s.endDate)}`}
                                className={`pointer-events-auto absolute top-0.5 flex h-5 items-center truncate px-1.5 text-[11px] font-medium leading-5 ${barClass(s)} ${s.startDate >= ws ? "rounded-l-full" : ""} ${s.endDate <= we ? "rounded-r-full" : ""}`}
                                style={{ left: `${left}%`, width: `calc(${width}% - 2px)` }}
                              >
                                {s.conflict && "⚠ "}
                                {label(s)}
                              </Link>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <MonthList stays={mine.filter((s) => s.startDate < next && s.endDate > month)} />
          </section>
        );
      })}
    </>
  );
}

function Legend() {
  const items: [string, string][] = [
    [SOURCE_STYLE.AIRBNB.dot, "Airbnb"],
    [SOURCE_STYLE.BOOKING.dot, "Booking"],
    [SOURCE_STYLE.DIRECT.dot, "Directe"],
    [SOURCE_STYLE.BLOCK.dot, "Blocage manuel"],
    ["bg-slate-100 border border-dashed border-slate-300", "Indispo. importée / écho"],
    ["bg-red-500", "Double réservation"],
  ];
  return (
    <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {items.map(([c, l]) => (
        <span key={l} className="flex items-center gap-1.5"><span className={`h-2.5 w-4 rounded-full ${c}`} />{l}</span>
      ))}
    </div>
  );
}

function MonthList({ stays }: { stays: Stay[] }) {
  if (!stays.length) return <p className="mt-3 text-sm text-slate-500">Aucun séjour ce mois-ci.</p>;
  return (
    <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-sm">
      {stays.map((s) => (
        <li key={s.id}>
          <Link href={`/reservations/${s.id}`} className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 hover:bg-slate-50 ${s.conflict ? "bg-red-50" : ""}`}>
            <SourceBadge source={s.source} isBlock={s.importedBlock} />
            <span className="tabular-nums">{formatDateFR(s.startDate, false)} → {formatDateFR(s.endDate, false)}</span>
            <span className="text-slate-500">{s.nights} nuit{s.nights > 1 ? "s" : ""}</span>
            <span className="font-medium">{label(s)}</span>
            {s.conflict && <span className="chip bg-red-600 text-white">Double réservation</span>}
            {s.echo && <span className="text-xs text-slate-400">(renvoyé par la plateforme, ignoré)</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
