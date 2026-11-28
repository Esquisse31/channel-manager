import Link from "next/link";
import { db } from "@/lib/db";
import { loadStays } from "@/lib/stays";
import { formatShortFR, todayISO } from "@/lib/dates";
import { eur, effectiveCommission } from "@/lib/money";
import { STATUS_LABEL } from "@/lib/constants";
import { Alerts } from "@/components/alerts";
import { Empty, Flash, PageHeader, SourceBadge, Tabs, sp, type SearchParams } from "@/components/ui";
import { AutoSubmitSelect } from "@/components/client";

const PERIODS = [
  { key: "avenir", label: "À venir" },
  { key: "encours", label: "En cours" },
  { key: "passees", label: "Passées" },
  { key: "toutes", label: "Toutes" },
];

export default async function ReservationsPage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const period = PERIODS.some((p) => p.key === sp(q.f)) ? sp(q.f) : "avenir";
  const source = sp(q.s);
  const pid = Number(sp(q.p)) || 0;
  const showBlocks = sp(q.b) === "1";
  const showCancelled = sp(q.a) === "1";
  const search = sp(q.q).trim().toLowerCase();
  const today = todayISO();
  const properties = await db.property.findMany({ orderBy: { id: "asc" } });
  const { stays } = await loadStays({ includeCancelled: true });

  let list = stays.filter((s) => {
    if (search) {
      const hay = [s.guestName, s.phone, s.email, s.notes, s.summary, s.property.name, s.phoneLast4].join(" ").toLowerCase();
      if (!hay.includes(search)) return false;
      return showCancelled || s.status !== "CANCELLED";
    }
    if (!showCancelled && s.status === "CANCELLED") return false;
    if (!showBlocks && (s.source === "BLOCK" || s.importedBlock || s.echo)) return false;
    if (source && s.source !== source) return false;
    if (pid && s.propertyId !== pid) return false;
    if (period === "avenir") return s.startDate > today;
    if (period === "encours") return s.startDate <= today && s.endDate >= today;
    if (period === "passees") return s.endDate < today;
    return true;
  });
  if (period === "passees" || period === "toutes") list = list.reverse();

  const link = (over: Record<string, string>) => {
    const params = new URLSearchParams({ f: period, s: source, p: String(pid || ""), b: showBlocks ? "1" : "", a: showCancelled ? "1" : "", q: search, ...over });
    for (const [k, v] of [...params]) if (!v) params.delete(k);
    return `/reservations?${params}`;
  };

  return (
    <>
      <PageHeader title="Réservations">
        <Link className="btn-primary" href="/reservations/nouvelle?type=directe">+ Réservation directe</Link>
      </PageHeader>
      <Flash ok={sp(q.ok)} err={sp(q.err)} />
      <Alerts />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs current={period} items={PERIODS.map((p) => ({ ...p, href: link({ f: p.key }) }))} />
        <form className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="f" value={period} />
          <input type="search" name="q" defaultValue={sp(q.q)} placeholder="Rechercher (nom, tél., notes…)" className="input w-56" />
          <AutoSubmitSelect name="s" defaultValue={source} className="input w-auto">
            <option value="">Toutes plateformes</option>
            <option value="AIRBNB">Airbnb</option>
            <option value="BOOKING">Booking</option>
            <option value="DIRECT">Directe</option>
            <option value="BLOCK">Blocage</option>
          </AutoSubmitSelect>
          {properties.length > 1 && (
            <AutoSubmitSelect name="p" defaultValue={String(pid)} className="input w-auto">
              <option value="0">Tous les logements</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </AutoSubmitSelect>
          )}
        </form>
        <div className="flex gap-3 text-sm text-slate-600">
          <Link href={link({ b: showBlocks ? "" : "1" })}>{showBlocks ? "☑" : "☐"} Blocages</Link>
          <Link href={link({ a: showCancelled ? "" : "1" })}>{showCancelled ? "☑" : "☐"} Annulées</Link>
        </div>
      </div>

      {list.length === 0 ? (
        <Empty>{search ? `Aucune réservation ne correspond à « ${sp(q.q)} ».` : "Aucune réservation pour ces filtres."}</Empty>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="hidden bg-slate-50 text-left text-xs text-slate-500 sm:table-header-group">
              <tr>
                <th className="px-3 py-2 font-medium">Dates</th>
                <th className="px-3 py-2 font-medium">Plateforme</th>
                <th className="px-3 py-2 font-medium">Voyageur</th>
                {properties.length > 1 && <th className="px-3 py-2 font-medium">Logement</th>}
                <th className="px-3 py-2 text-right font-medium">Nuits</th>
                <th className="px-3 py-2 text-right font-medium">Montant</th>
                <th className="px-3 py-2 text-right font-medium">Net</th>
                <th className="px-3 py-2 font-medium">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((s) => {
                const com = effectiveCommission(s, s.property);
                return (
                  <tr key={s.id} className={`relative block sm:table-row hover:bg-slate-50 ${s.conflict ? "bg-red-50" : ""} ${s.status === "CANCELLED" ? "text-slate-400" : ""}`}>
                    <td className="block px-3 pt-2.5 tabular-nums sm:table-cell sm:py-2.5">
                      <Link href={`/reservations/${s.id}`} className="font-medium after:absolute after:inset-0">
                        {formatShortFR(s.startDate)} → {formatShortFR(s.endDate)}
                      </Link>
                    </td>
                    <td className="inline-block px-3 py-1 sm:table-cell sm:py-2.5"><SourceBadge source={s.source} isBlock={s.importedBlock} /></td>
                    <td className="inline-block px-3 py-1 sm:table-cell sm:py-2.5">
                      {s.guestName || <span className="text-slate-400">{s.source === "BLOCK" ? s.summary || "Blocage" : "Nom à compléter"}</span>}
                      {s.conflict && <span className="chip ml-2 bg-red-600 text-white">Double résa</span>}
                    </td>
                    {properties.length > 1 && <td className="inline-block px-3 py-1 text-slate-600 sm:table-cell sm:py-2.5">{s.property.name}</td>}
                    <td className="inline-block px-3 py-1 text-slate-600 sm:table-cell sm:py-2.5 sm:text-right">{s.nights} n.</td>
                    <td className="inline-block px-3 py-1 tabular-nums sm:table-cell sm:py-2.5 sm:text-right">{eur(s.amount)}</td>
                    <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell">{s.amount != null ? eur(s.amount - com) : "—"}</td>
                    <td className="inline-block px-3 pb-2.5 pt-1 text-xs sm:table-cell sm:py-2.5">{STATUS_LABEL[s.status]}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
