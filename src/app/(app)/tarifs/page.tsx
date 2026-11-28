import Link from "next/link";
import { db } from "@/lib/db";
import { loadStays } from "@/lib/stays";
import { addDays, formatDateFR, todayISO } from "@/lib/dates";
import { pct } from "@/lib/money";
import { occupiedNights, priceRanges, settingsFromProperty, suggestPrices } from "@/lib/pricing";
import { addPriceEvent, deletePriceEvent, savePricing } from "@/app/actions";
import { CopyButton, SubmitButton } from "@/components/client";
import { Flash, PageHeader, Tabs, sp, type SearchParams } from "@/components/ui";

const MONTHS = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];
const HORIZON = 90;

export default async function PricingPage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const today = todayISO();
  const properties = await db.property.findMany({ orderBy: { id: "asc" } });
  const p = properties.find((x) => x.id === Number(sp(q.p))) ?? properties[0];
  if (!p) return null;
  const { stays } = await loadStays({ from: addDays(today, -1), to: addDays(today, HORIZON + 40) });
  const mine = stays.filter((s) => s.propertyId === p.id);
  const occupied = occupiedNights(mine);
  const settings = settingsFromProperty(p);
  const prices = suggestPrices(settings, occupied, today, today, HORIZON);
  const ranges = priceRanges([...prices.values()]);
  const markup = (n: number) => Math.round(n * (1 + p.bookingMarkupPct / 100));

  const occ = (days: number) => {
    let booked = 0;
    for (let i = 0; i < days; i++) if (occupied.has(addDays(today, i))) booked++;
    return booked / days;
  };
  const orphans = [...prices.values()].filter((x) => x.orphan);
  const textForPlatforms = ranges
    .map((r) => `${formatDateFR(r.first, false)}${r.nights > 1 ? ` → ${formatDateFR(r.last, false)} (nuits)` : ""} : ${r.price} € Airbnb / ${markup(r.price)} € Booking`)
    .join("\n");
  const avg = prices.size ? Math.round([...prices.values()].reduce((a, x) => a + x.price, 0) / prices.size) : 0;

  return (
    <>
      <PageHeader title="Tarifs conseillés" />
      <Flash ok={sp(q.ok)} err={sp(q.err)} />
      {properties.length > 1 && (
        <div className="mb-4">
          <Tabs current={String(p.id)} items={properties.map((x) => ({ key: String(x.id), label: x.name, href: `/tarifs?p=${x.id}` }))} />
        </div>
      )}

      <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
        Les calendriers iCal ne transmettent pas les prix : l'application <strong>calcule</strong> le bon prix pour chaque nuit libre,
        et c'est à vous de le <strong>reporter</strong> dans Airbnb et Booking (une fois par semaine suffit). Les prix ne descendent
        jamais sous votre plancher de <strong>{p.minPrice} €</strong>.
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[30, 60, 90].map((d) => (
          <div key={d} className="card py-3">
            <div className="text-xs text-slate-500">Occupation {d} prochains jours</div>
            <div className={`text-2xl font-semibold ${occ(d) * 100 >= p.targetOccupancy ? "text-emerald-700" : ""}`}>{pct(occ(d))}</div>
            <div className="text-xs text-slate-500">objectif {p.targetOccupancy} %</div>
          </div>
        ))}
        <div className="card py-3">
          <div className="text-xs text-slate-500">Prix moyen conseillé</div>
          <div className="text-2xl font-semibold">{avg ? `${avg} €` : "—"}</div>
          <div className="text-xs text-slate-500">{prices.size} nuits libres sur {HORIZON} j</div>
        </div>
      </div>

      {orphans.length > 0 && (
        <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>{orphans.length} nuit(s) « trou »</strong> entre deux séjours :{" "}
          {orphans.slice(0, 6).map((o) => formatDateFR(o.date, false)).join(", ")}
          {orphans.length > 6 ? "…" : ""}. Pensez à autoriser une durée minimale de 1 nuit sur ces dates dans Airbnb et Booking, sinon elles resteront vides.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="lg:col-span-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="font-semibold">Prix à reporter ({HORIZON} prochains jours)</h2>
            {ranges.length > 0 && <CopyButton text={textForPlatforms} label="Copier la liste" />}
          </div>
          {ranges.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">Aucune nuit libre : tout est réservé !</p>
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">Nuits</th>
                    <th className="px-3 py-2 text-right font-medium">Airbnb</th>
                    <th className="px-3 py-2 text-right font-medium">Booking</th>
                    <th className="hidden px-3 py-2 font-medium md:table-cell">Pourquoi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ranges.map((r) => {
                    const reasons = prices.get(r.first)!.reasons;
                    return (
                      <tr key={r.first} className={r.orphan ? "bg-amber-50/60" : ""}>
                        <td className="px-3 py-2">
                          <div className="font-medium">
                            {formatDateFR(r.first, false)}
                            {r.nights > 1 && <> → {formatDateFR(r.last, false)}</>}
                          </div>
                          <div className="text-xs text-slate-500">{r.nights} nuit{r.nights > 1 ? "s" : ""}{r.orphan ? " · trou" : ""}</div>
                        </td>
                        <td className={`px-3 py-2 text-right font-semibold tabular-nums ${r.price < p.basePrice ? "text-emerald-700" : r.price > p.basePrice ? "text-amber-700" : ""}`}>{r.price} €</td>
                        <td className="px-3 py-2 text-right tabular-nums">{markup(r.price)} €</td>
                        <td className="hidden px-3 py-2 text-xs text-slate-500 md:table-cell">{reasons.length ? reasons.join(" · ") : "Prix de base"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-xs text-slate-500">
            Vert : sous le prix de base (pour remplir). Orange : au-dessus (forte demande). Ces prix s'affichent aussi sur les cases libres du{" "}
            <Link href="/planning" className="underline">planning</Link>.
          </p>
        </section>

        <section className="space-y-5 lg:col-span-2">
          <form action={savePricing} className="card space-y-4">
            <input type="hidden" name="id" value={p.id} />
            <h2 className="font-semibold">Réglages — {p.name}</h2>
            <div className="grid grid-cols-3 gap-2">
              <label><span className="label">Plancher (€)</span><input name="minPrice" inputMode="decimal" defaultValue={p.minPrice} className="input" /></label>
              <label><span className="label">Base (€)</span><input name="basePrice" inputMode="decimal" defaultValue={p.basePrice} className="input" /></label>
              <label><span className="label">Maximum (€)</span><input name="maxPrice" inputMode="decimal" defaultValue={p.maxPrice} className="input" /></label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label><span className="label">Week-end (ven. et sam.) %</span><input name="weekendPct" inputMode="decimal" defaultValue={p.weekendPct} className="input" /></label>
              <label><span className="label">Objectif d'occupation %</span><input name="targetOccupancy" inputMode="decimal" defaultValue={p.targetOccupancy} className="input" /></label>
              <label><span className="label">Dernière minute : à partir de (jours)</span><input name="lastMinuteDays" type="number" min={0} defaultValue={p.lastMinuteDays} className="input" /></label>
              <label><span className="label">Baisse maximale le jour même %</span><input name="lastMinutePct" inputMode="decimal" defaultValue={p.lastMinutePct} className="input" /></label>
              <label><span className="label">Baisse pour un « trou » %</span><input name="orphanPct" inputMode="decimal" defaultValue={p.orphanPct} className="input" /></label>
              <label><span className="label">Majoration Booking %</span><input name="bookingMarkupPct" inputMode="decimal" defaultValue={p.bookingMarkupPct} className="input" /></label>
            </div>
            <div>
              <span className="label">Saisonnalité (% par mois)</span>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {settings.monthPcts.map((m, i) => (
                  <label key={i} className="text-center">
                    <span className="block text-[11px] text-slate-500">{MONTHS[i]}</span>
                    <input name={`m${i}`} inputMode="decimal" defaultValue={m} className="input px-1 text-center" />
                  </label>
                ))}
              </div>
            </div>
            <p className="text-xs text-slate-500">
              La majoration Booking compense sa commission plus élevée (17 % contre 3 % à 15 % sur Airbnb). Mettez 0 pour le même prix partout.
            </p>
            <SubmitButton>Enregistrer et recalculer</SubmitButton>
          </form>

          <div className="card space-y-3">
            <h2 className="font-semibold">Périodes spéciales</h2>
            <p className="text-xs text-slate-500">Festivals, salons, vacances scolaires, ponts… (positif = hausse, négatif = baisse).</p>
            {settings.events.length > 0 && (
              <ul className="divide-y divide-slate-100 text-sm">
                {settings.events.map((e, i) => (
                  <li key={i} className="flex items-center justify-between gap-2 py-2">
                    <span>
                      <strong>{e.label}</strong> · {formatDateFR(e.start, false)} → {formatDateFR(addDays(e.end, -1), false)} ·{" "}
                      <span className={e.pct >= 0 ? "text-amber-700" : "text-emerald-700"}>{e.pct > 0 ? "+" : ""}{e.pct} %</span>
                    </span>
                    <form action={deletePriceEvent}>
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="index" value={i} />
                      <button className="text-xs text-red-700 hover:underline">Supprimer</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <form action={addPriceEvent} className="grid grid-cols-2 gap-2">
              <input type="hidden" name="id" value={p.id} />
              <label className="col-span-2"><span className="label">Nom</span><input name="label" placeholder="Ex. Festival, vacances de Pâques" className="input" /></label>
              <label><span className="label">Première nuit</span><input type="date" name="first" required className="input" /></label>
              <label><span className="label">Dernière nuit</span><input type="date" name="last" className="input" /></label>
              <label><span className="label">Variation %</span><input name="pct" inputMode="decimal" defaultValue={20} className="input" /></label>
              <div className="flex items-end"><SubmitButton className="btn-secondary w-full">+ Ajouter</SubmitButton></div>
            </form>
          </div>
        </section>
      </div>
    </>
  );
}
