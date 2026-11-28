import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatDateTimeFR } from "@/lib/dates";
import { exportUrl } from "@/lib/tokens";
import { SOURCE_LABEL, type Platform } from "@/lib/constants";
import { deleteProperty, regenerateToken, saveFeed, syncNow, updateProperty } from "@/app/actions";
import { ConfirmButton, CopyButton, SubmitButton } from "@/components/client";
import { Flash, PageHeader, sp, type SearchParams } from "@/components/ui";

const HELP: Record<Platform, { import: string; export: string }> = {
  AIRBNB: {
    import: "Airbnb → Annonces → votre annonce → Disponibilités → Synchronisation des calendriers → « Exporter le calendrier » : copiez le lien.",
    export: "Airbnb → … → Synchronisation des calendriers → « Importer un calendrier » : collez ce lien, nommez-le « Channel Manager ».",
  },
  BOOKING: {
    import: "Extranet Booking → Tarifs et disponibilités → Synchroniser les calendriers → « Exporter le calendrier » : copiez le lien.",
    export: "Extranet Booking → … → Synchroniser les calendriers → « Importer un calendrier » : collez ce lien.",
  },
};

export default async function PropertyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const { id } = await params;
  const q = await searchParams;
  const p = await db.property.findUnique({
    where: { id: Number(id) },
    include: { feeds: { include: { logs: { orderBy: { id: "desc" }, take: 8 } } } },
  });
  if (!p) notFound();
  const path = `/logements/${p.id}`;

  return (
    <>
      <div className="mb-2 text-sm"><Link href="/logements" className="text-slate-500 hover:underline">← Logements</Link></div>
      <PageHeader title={p.name} />
      <Flash ok={sp(q.ok)} err={sp(q.err)} />

      <section className="mb-6">
        <h2 className="mb-1 font-semibold">1. Importer les calendriers des plateformes</h2>
        <p className="mb-3 text-sm text-slate-600">Collez l'URL iCal <strong>d'export</strong> fournie par chaque plateforme. L'application la relit automatiquement.</p>
        <div className="grid gap-4 lg:grid-cols-2">
          {(["AIRBNB", "BOOKING"] as Platform[]).map((pl) => {
            const f = p.feeds.find((x) => x.platform === pl);
            return (
              <div key={pl} className="card space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-medium">{SOURCE_LABEL[pl]}</h3>
                  {f && (
                    <span className={`chip ${f.lastStatus === "OK" ? "bg-emerald-100 text-emerald-800" : f.lastStatus === "ERROR" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}`}>
                      {f.lastStatus === "OK" ? "Synchro OK" : f.lastStatus === "ERROR" ? "Erreur" : "En attente"}
                    </span>
                  )}
                </div>
                <form action={saveFeed} className="space-y-2">
                  <input type="hidden" name="propertyId" value={p.id} />
                  <input type="hidden" name="platform" value={pl} />
                  <input name="url" type="url" defaultValue={f?.url ?? ""} placeholder="https://…ics" className="input font-mono text-xs" />
                  <p className="text-xs text-slate-500">{HELP[pl].import}</p>
                  <SubmitButton className="btn-secondary" pendingText="Vérification…">Enregistrer et tester</SubmitButton>
                </form>
                {f && (
                  <div className="border-t border-slate-100 pt-3 text-sm">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-slate-600">Dernière synchro réussie : <strong>{formatDateTimeFR(f.lastSuccessAt)}</strong></span>
                      <form action={syncNow}>
                        <input type="hidden" name="feedId" value={f.id} />
                        <input type="hidden" name="returnTo" value={path} />
                        <SubmitButton className="btn text-slate-600 hover:bg-slate-100" pendingText="…">⟳ Synchroniser</SubmitButton>
                      </form>
                    </div>
                    {f.lastStatus === "ERROR" && <p className="mb-2 rounded bg-red-50 p-2 text-xs text-red-800">{f.lastError}</p>}
                    <details>
                      <summary className="cursor-pointer text-xs text-slate-500">Journal des synchros</summary>
                      <ul className="mt-2 space-y-1 text-xs">
                        {f.logs.map((l) => (
                          <li key={l.id} className="flex gap-2">
                            <span className={l.status === "OK" ? "text-emerald-600" : "text-red-600"}>{l.status === "OK" ? "✓" : "✗"}</span>
                            <span className="tabular-nums text-slate-500">{formatDateTimeFR(l.createdAt)}</span>
                            <span>{l.status === "OK" ? `${l.message} · +${l.added} / ~${l.updated} / −${l.cancelled}` : l.message}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="mb-6">
        <h2 className="mb-1 font-semibold">2. Donner le calendrier de l'application aux plateformes</h2>
        <p className="mb-3 text-sm text-slate-600">
          Chaque plateforme a sa propre URL : elle contient les réservations des <em>autres</em> plateformes, vos réservations directes et vos blocages.
          C'est ce qui empêche les doubles réservations. Ne partagez pas ces liens.
        </p>
        <div className="grid gap-4 lg:grid-cols-2">
          {(["AIRBNB", "BOOKING"] as Platform[]).map((pl) => {
            const url = exportUrl(pl === "AIRBNB" ? p.exportTokenAirbnb : p.exportTokenBooking);
            return (
              <div key={pl} className="card space-y-2">
                <h3 className="font-medium">À coller dans {SOURCE_LABEL[pl]}</h3>
                <div className="flex gap-2">
                  <input readOnly value={url} className="input font-mono text-xs" />
                  <CopyButton text={url} />
                </div>
                <p className="text-xs text-slate-500">{HELP[pl].export}</p>
                <form action={regenerateToken}>
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="platform" value={pl} />
                  <ConfirmButton className="text-xs text-slate-500 underline" message="L'ancienne URL cessera de fonctionner. Il faudra coller la nouvelle dans la plateforme. Continuer ?">
                    Générer une nouvelle URL secrète
                  </ConfirmButton>
                </form>
              </div>
            );
          })}
        </div>
        {(process.env.PUBLIC_URL ?? "").includes("localhost") && (
          <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            L'application tourne en local : Airbnb et Booking ne peuvent pas lire ces URL tant qu'elle n'est pas en ligne (voir README, « Mise en ligne »).
          </p>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-semibold">3. Informations du logement</h2>
        <form action={updateProperty} className="card grid gap-3 sm:grid-cols-4">
          <input type="hidden" name="id" value={p.id} />
          <div className="sm:col-span-2"><label className="label">Nom</label><input name="name" defaultValue={p.name} required className="input" /></div>
          <div><label className="label">Capacité</label><input type="number" min={1} name="capacity" defaultValue={p.capacity} className="input" /></div>
          <div><label className="label">Frais de ménage (€)</label><input inputMode="decimal" name="cleaningFee" defaultValue={p.cleaningFee} className="input" /></div>
          <div className="sm:col-span-4"><label className="label">Adresse</label><input name="address" defaultValue={p.address} className="input" /></div>
          <div><label className="label">Heure d'arrivée</label><input type="time" name="checkInTime" defaultValue={p.checkInTime} className="input" /></div>
          <div><label className="label">Heure de départ</label><input type="time" name="checkOutTime" defaultValue={p.checkOutTime} className="input" /></div>
          <div><label className="label">Commission Airbnb (%)</label><input inputMode="decimal" name="airbnbCommission" defaultValue={p.airbnbCommission} className="input" /></div>
          <div><label className="label">Commission Booking (%)</label><input inputMode="decimal" name="bookingCommission" defaultValue={p.bookingCommission} className="input" /></div>
          <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-4">
            <SubmitButton>Enregistrer</SubmitButton>
            <ConfirmButton formAction={deleteProperty} message="Supprimer ce logement et toutes ses réservations ? Cette action est définitive.">Supprimer ce logement</ConfirmButton>
          </div>
        </form>
      </section>
    </>
  );
}
