import Link from "next/link";
import { db } from "@/lib/db";
import { isGuestStay, loadStays, type Stay } from "@/lib/stays";
import { addDays, formatDateFR, todayISO } from "@/lib/dates";
import { eur } from "@/lib/money";
import { fillTemplate, templateValues } from "@/lib/templates";
import { SOURCE_LABEL, type Source } from "@/lib/constants";
import { toggleCleaning } from "@/app/actions";
import { Alerts, SyncButton } from "@/components/alerts";
import { SubmitButton } from "@/components/client";
import { MessageMenu } from "@/components/message-menu";
import { Flash, SourceBadge, sp, type SearchParams } from "@/components/ui";

export default async function TodayPage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const today = todayISO();
  const tomorrow = addDays(today, 1);
  const in7 = addDays(today, 7);
  const [{ stays }, templates, feeds] = await Promise.all([
    loadStays({ from: addDays(today, -1), to: addDays(in7, 1) }),
    db.messageTemplate.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    db.feed.count(),
  ]);
  const guests = stays.filter(isGuestStay);
  const cleanings = await db.cleaning.findMany({ where: { reservationId: { in: guests.map((g) => g.id) } } });
  const cleaningOf = new Map(cleanings.map((c) => [c.reservationId, c]));

  const arrivalsToday = guests.filter((s) => s.startDate === today);
  const departuresToday = guests.filter((s) => s.endDate === today);
  const inHouse = guests.filter((s) => s.startDate < today && s.endDate > today);
  const cleaningToday = guests.filter((s) => (cleaningOf.get(s.id)?.date ?? s.endDate) === today);
  const arrivalsTomorrow = guests.filter((s) => s.startDate === tomorrow);
  const departuresTomorrow = guests.filter((s) => s.endDate === tomorrow);
  const nextDays = guests
    .flatMap((s) => [
      ...(s.startDate > tomorrow && s.startDate <= in7 ? [{ s, kind: "arrivée" as const, date: s.startDate }] : []),
      ...(s.endDate > tomorrow && s.endDate <= in7 ? [{ s, kind: "départ" as const, date: s.endDate }] : []),
    ])
    .sort((a, b) => a.date.localeCompare(b.date) || (a.kind === "départ" ? -1 : 1));

  const messagesFor = (s: Stay) => templates.map((t) => ({ name: t.name, text: fillTemplate(t.body, templateValues(s, s.property)) }));

  const dateTitle = formatDateFR(today).replace(/^\w/, (c) => c.toUpperCase());

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Aujourd'hui</h1>
          <p className="text-sm text-slate-500">{dateTitle}</p>
        </div>
        <div className="flex gap-2">
          <SyncButton returnTo="/" />
          <Link className="btn-primary" href="/planning">Ouvrir le planning</Link>
        </div>
      </div>
      <Flash ok={sp(q.ok)} err={sp(q.err)} />
      <Alerts />

      {feeds === 0 && (
        <div className="card mb-5 border-amber-200 bg-amber-50 text-sm text-amber-900">
          <strong>Première étape :</strong> ajoutez les URL iCal d'Airbnb et de Booking dans{" "}
          <Link href="/logements" className="underline">Logements & synchro</Link> pour importer vos réservations.
        </div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Counter label="Arrivées" value={arrivalsToday.length} />
        <Counter label="Départs" value={departuresToday.length} />
        <Counter label="Ménages" value={cleaningToday.filter((s) => cleaningOf.get(s.id)?.status !== "DONE").length} sub="à faire" />
        <Counter label="Logements occupés" value={inHouse.length + arrivalsToday.length} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Arrivées du jour" empty="Aucune arrivée aujourd'hui.">
          {arrivalsToday.map((s) => (
            <StayRow key={s.id} s={s} extra={`à partir de ${s.property.checkInTime}`} messages={messagesFor(s)} />
          ))}
        </Section>

        <Section title="Départs et ménages du jour" empty="Aucun départ aujourd'hui.">
          {departuresToday.map((s) => {
            const c = cleaningOf.get(s.id);
            const done = c?.status === "DONE";
            const nextArrival = arrivalsToday.find((a) => a.propertyId === s.propertyId);
            return (
              <StayRow
                key={s.id}
                s={s}
                extra={`départ avant ${s.property.checkOutTime}${nextArrival ? ` · nouvelle arrivée à ${s.property.checkInTime} !` : ""}`}
                messages={messagesFor(s)}
                action={
                  <form action={toggleCleaning}>
                    <input type="hidden" name="reservationId" value={s.id} />
                    <input type="hidden" name="done" value={done ? "0" : "1"} />
                    <input type="hidden" name="returnTo" value="/" />
                    <SubmitButton className={done ? "btn-secondary py-1.5 text-xs" : "btn-primary py-1.5 text-xs"}>{done ? "✓ Ménage fait" : "Ménage fait ?"}</SubmitButton>
                  </form>
                }
              />
            );
          })}
        </Section>

        <Section title="Demain" empty="Rien de prévu demain.">
          {departuresTomorrow.map((s) => <StayRow key={`d${s.id}`} s={s} tag="Départ" messages={messagesFor(s)} />)}
          {arrivalsTomorrow.map((s) => <StayRow key={`a${s.id}`} s={s} tag="Arrivée" messages={messagesFor(s)} />)}
        </Section>

        <Section title="En ce moment" empty="Aucun voyageur sur place.">
          {inHouse.map((s) => <StayRow key={s.id} s={s} extra={`jusqu'au ${formatDateFR(s.endDate, false)}`} messages={messagesFor(s)} />)}
        </Section>
      </div>

      <section className="mt-6">
        <h2 className="mb-2 font-semibold">7 prochains jours</h2>
        {nextDays.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">Rien de prévu.</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {nextDays.map(({ s, kind, date }) => (
              <li key={`${kind}${s.id}`}>
                <Link href={`/reservations/${s.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm hover:bg-slate-50">
                  <span className="w-24 shrink-0 font-medium">{formatDateFR(date, false)}</span>
                  <span className={`chip ${kind === "arrivée" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>{kind === "arrivée" ? "↘ Arrivée" : "↗ Départ"}</span>
                  <span className="min-w-0 flex-1 truncate">{s.guestName || <span className="text-slate-400">nom à compléter</span>}</span>
                  <span className="hidden text-slate-500 sm:inline">{s.property.name}</span>
                  <SourceBadge source={s.source} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function Counter({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className="card py-3">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="text-2xl font-semibold tabular-nums">
        {value} {sub && <span className="text-xs font-normal text-slate-500">{sub}</span>}
      </div>
    </div>
  );
}

function Section({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] | React.ReactNode }) {
  const items = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean);
  return (
    <section>
      <h2 className="mb-2 font-semibold">{title}</h2>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">{empty}</p>
      ) : (
        <ul className="space-y-2">{items}</ul>
      )}
    </section>
  );
}

function StayRow({ s, extra, tag, action, messages }: { s: Stay; extra?: string; tag?: string; action?: React.ReactNode; messages: { name: string; text: string }[] }) {
  const phone = s.phone.replace(/\s/g, "");
  return (
    <li className={`card p-3 ${s.conflict ? "border-red-300 bg-red-50" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <Link href={`/reservations/${s.id}`} className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {tag && <span className={`chip ${tag === "Arrivée" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>{tag}</span>}
            <span className="font-medium">{s.guestName || <span className="text-slate-400">Nom à compléter</span>}</span>
            <SourceBadge source={s.source} />
          </div>
          <div className="mt-0.5 text-sm text-slate-600">
            {s.property.name} · {s.nights} nuit{s.nights > 1 ? "s" : ""}
            {s.guestsCount ? ` · ${s.guestsCount} pers.` : ""}
            {s.amount != null ? ` · ${eur(s.amount)}` : ""}
          </div>
          {extra && <div className="text-xs text-slate-500">{extra}</div>}
        </Link>
        {action}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {phone ? (
          <a href={`tel:${phone}`} className="btn-secondary py-1 text-xs">📞 Appeler</a>
        ) : s.phoneLast4 ? (
          <span className="py-1 text-xs text-slate-500">Tél. finissant par {s.phoneLast4} — voir {SOURCE_LABEL[s.source as Source]}</span>
        ) : null}
        <MessageMenu messages={messages} />
      </div>
    </li>
  );
}
