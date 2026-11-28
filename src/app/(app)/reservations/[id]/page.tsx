import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { loadStays } from "@/lib/stays";
import { formatDateFR, formatDateTimeFR } from "@/lib/dates";
import { defaultRate, eur, effectiveCommission } from "@/lib/money";
import { fillTemplate, templateValues } from "@/lib/templates";
import { SOURCE_LABEL, type Source } from "@/lib/constants";
import { deleteReservation, updateCleaning, updateReservation } from "@/app/actions";
import { ConfirmButton, CopyButton, SubmitButton } from "@/components/client";
import { Flash, PageHeader, SourceBadge, sp, type SearchParams } from "@/components/ui";

export default async function ReservationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const { id } = await params;
  const q = await searchParams;
  const r = await db.reservation.findUnique({ where: { id: Number(id) }, include: { property: true, feed: true, cleaning: true } });
  if (!r) notFound();
  const [properties, templates, { stays }] = await Promise.all([
    db.property.findMany({ orderBy: { id: "asc" } }),
    db.messageTemplate.findMany({ orderBy: { sortOrder: "asc" } }),
    loadStays({ includeCancelled: true, from: r.startDate, to: r.endDate }),
  ]);
  const me = stays.find((s) => s.id === r.id);
  const others = me?.conflict
    ? stays.filter((s) => s.id !== r.id && s.conflict && s.propertyId === r.propertyId && s.startDate < r.endDate && s.endDate > r.startDate)
    : [];

  const isBlock = r.source === "BLOCK";
  const importedBlock = r.isBlock && (r.source === "AIRBNB" || r.source === "BOOKING");
  const manual = r.source === "DIRECT" || isBlock;
  const nights = me?.nights ?? 0;
  const com = effectiveCommission(r, r.property);
  const rate = defaultRate(r.property, r.source);
  const values = templateValues(r, r.property);
  const title = isBlock ? "Blocage manuel" : importedBlock ? "Indisponibilité importée" : r.guestName || `Réservation ${SOURCE_LABEL[r.source as Source]}`;

  return (
    <>
      <div className="mb-2 text-sm"><Link href="/reservations" className="text-slate-500 hover:underline">← Réservations</Link></div>
      <PageHeader title={title}>
        <SourceBadge source={r.source} isBlock={r.isBlock} />
        {r.status === "CANCELLED" && <span className="chip bg-slate-200 text-slate-700">Annulée</span>}
      </PageHeader>
      <Flash ok={sp(q.ok)} err={sp(q.err)} />

      {others.length > 0 && (
        <div className="mb-4 rounded-xl border-2 border-red-500 bg-red-50 p-4 text-sm text-red-900">
          <strong>Double réservation :</strong> ce séjour chevauche{" "}
          {others.map((o, i) => (
            <span key={o.id}>
              {i > 0 && ", "}
              <Link className="underline" href={`/reservations/${o.id}`}>
                {SOURCE_LABEL[o.source as Source]} du {formatDateFR(o.startDate)} au {formatDateFR(o.endDate)}
              </Link>
            </span>
          ))}
          .
        </div>
      )}
      {me?.echo && (
        <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
          Ces dates sont un « écho » : la plateforme renvoie un séjour qu'elle a reçu de cette application. Il est ignoré dans les statistiques et les alertes.
        </div>
      )}
      {importedBlock && (
        <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
          Airbnb indique ces dates comme indisponibles (blocage fait sur Airbnb, ou dates reçues d'un autre calendrier). Elles ne sont pas renvoyées à Booking :
          pour bloquer des dates sur les deux plateformes, faites-le dans cette application (« Bloquer des dates »).
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <form action={updateReservation} className="card space-y-4 lg:col-span-2">
          <input type="hidden" name="id" value={r.id} />
          <h2 className="font-semibold">Séjour</h2>
          {manual ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="label">Logement</label>
                <select name="propertyId" defaultValue={r.propertyId} className="input">
                  {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div><label className="label">Arrivée</label><input type="date" name="startDate" defaultValue={r.startDate} required className="input" /></div>
              <div><label className="label">Départ</label><input type="date" name="endDate" defaultValue={r.endDate} required className="input" /></div>
            </div>
          ) : (
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div><dt className="label">Logement</dt><dd>{r.property.name}</dd></div>
              <div><dt className="label">Arrivée</dt><dd>{formatDateFR(r.startDate)}</dd></div>
              <div><dt className="label">Départ</dt><dd>{formatDateFR(r.endDate)}</dd></div>
              <div><dt className="label">Nuits</dt><dd>{nights}</dd></div>
            </dl>
          )}

          {isBlock ? (
            <>
              <div><label className="label">Motif</label><input name="reason" defaultValue={r.summary} placeholder="Travaux, usage perso…" className="input" /></div>
              <div><label className="label">Notes</label><textarea name="notes" defaultValue={r.notes} rows={3} className="input" /></div>
            </>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><label className="label">Nom du voyageur</label><input name="guestName" defaultValue={r.guestName} className="input" /></div>
                <div><label className="label">Nombre de voyageurs</label><input type="number" min={1} name="guestsCount" defaultValue={r.guestsCount ?? ""} className="input" /></div>
                <div>
                  <label className="label">Téléphone</label>
                  <input type="tel" name="phone" defaultValue={r.phone} placeholder={r.phoneLast4 ? `… ${r.phoneLast4}` : ""} className="input" />
                </div>
                <div><label className="label">Email</label><input type="email" name="email" defaultValue={r.email} className="input" /></div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div><label className="label">Montant total payé par le voyageur (€)</label><input inputMode="decimal" name="amount" defaultValue={r.amount ?? ""} className="input" /></div>
                <div>
                  <label className="label">Commission plateforme (€)</label>
                  <input inputMode="decimal" name="commission" defaultValue={r.commission ?? ""} placeholder={r.amount != null && rate ? `${com.toFixed(2)} (auto ${rate} %)` : rate ? `auto ${rate} %` : "0"} className="input" />
                </div>
                <div><span className="label">Net</span><div className="py-2 text-sm font-semibold tabular-nums">{r.amount != null ? eur(r.amount - com) : "—"}</div></div>
              </div>
              <div><label className="label">Notes</label><textarea name="notes" defaultValue={r.notes} rows={3} className="input" /></div>
            </>
          )}
          {manual && (
            <div>
              <label className="label">Statut</label>
              <select name="status" defaultValue={r.status} className="input w-auto">
                <option value="CONFIRMED">Confirmée</option>
                <option value="CANCELLED">Annulée</option>
              </select>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <SubmitButton pendingText="Enregistrement…">Enregistrer</SubmitButton>
            {manual && (
              <ConfirmButton formAction={deleteReservation} message="Supprimer définitivement ? Les dates seront de nouveau disponibles sur les plateformes.">
                Supprimer
              </ConfirmButton>
            )}
          </div>
        </form>

        <div className="space-y-5">
          {!manual && (
            <div className="card space-y-2 text-sm">
              <h2 className="font-semibold">Infos plateforme</h2>
              <p><span className="text-slate-500">Libellé iCal :</span> {r.summary || "—"}</p>
              {r.phoneLast4 && <p><span className="text-slate-500">Téléphone (4 derniers chiffres) :</span> {r.phoneLast4}</p>}
              {r.platformUrl && <p><a href={r.platformUrl} target="_blank" rel="noreferrer" className="underline">Ouvrir sur {SOURCE_LABEL[r.source as Source]} ↗</a></p>}
              <p className="text-xs text-slate-500">Vu pour la dernière fois dans le flux : {formatDateTimeFR(r.lastSeenAt)}</p>
              <p className="text-xs text-slate-500">Les dates viennent de la plateforme : modifiez-les là-bas, elles seront mises à jour à la prochaine synchro.</p>
            </div>
          )}

          {!isBlock && !importedBlock && (
            <form action={updateCleaning} className="card space-y-3">
              <input type="hidden" name="reservationId" value={r.id} />
              <input type="hidden" name="returnTo" value={`/reservations/${r.id}`} />
              <h2 className="font-semibold">Ménage</h2>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label">Date prévue</label><input type="date" name="date" defaultValue={r.cleaning?.date ?? r.endDate} className="input" /></div>
                <div>
                  <label className="label">Statut</label>
                  <select name="status" defaultValue={r.cleaning?.status ?? "TODO"} className="input">
                    <option value="TODO">À faire</option>
                    <option value="DONE">Fait</option>
                  </select>
                </div>
              </div>
              <div><label className="label">Intervenant</label><input name="assignee" defaultValue={r.cleaning?.assignee ?? ""} className="input" /></div>
              <div><label className="label">Notes ménage</label><textarea name="notes" defaultValue={r.cleaning?.notes ?? ""} rows={2} className="input" /></div>
              <SubmitButton className="btn-secondary">Enregistrer le ménage</SubmitButton>
            </form>
          )}
        </div>
      </div>

      {!isBlock && !importedBlock && templates.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 font-semibold">Messages prêts à envoyer</h2>
          {!r.guestName && <p className="mb-2 text-sm text-amber-700">Astuce : renseignez le nom du voyageur pour remplir {"{prénom}"}.</p>}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {templates.map((t) => {
              const text = fillTemplate(t.body, values);
              return (
                <div key={t.id} className="card flex flex-col">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="text-sm font-medium">{t.name}</h3>
                    <CopyButton text={text} />
                  </div>
                  <pre className="flex-1 whitespace-pre-wrap font-sans text-sm text-slate-700">{text}</pre>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
