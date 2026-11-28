import Link from "next/link";
import { db } from "@/lib/db";
import { loadStays } from "@/lib/stays";
import { addDays, formatDateFR, formatDateTimeFR, todayISO } from "@/lib/dates";
import { SOURCE_LABEL, type Source } from "@/lib/constants";
import { syncNow } from "@/app/actions";
import { SubmitButton } from "./client";

/** Bandeau rouge : doubles réservations à venir et calendriers en erreur. */
export async function Alerts() {
  const today = todayISO();
  const [{ conflicts }, feeds] = await Promise.all([
    loadStays({ from: today }),
    db.feed.findMany({ include: { property: true } }),
  ]);
  const staleLimit = new Date(Date.now() - 3 * 3600_000);
  const broken = feeds.filter((f) => f.lastStatus === "ERROR" || (f.lastSuccessAt && f.lastSuccessAt < staleLimit));
  if (!conflicts.length && !broken.length) return null;
  return (
    <div className="mb-5 space-y-3">
      {conflicts.length > 0 && (
        <div className="rounded-xl border-2 border-red-500 bg-red-50 p-4 text-red-900">
          <div className="mb-2 flex items-center gap-2 font-semibold">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-sm text-white">!</span>
            {conflicts.length === 1 ? "Double réservation détectée" : `${conflicts.length} doubles réservations détectées`}
          </div>
          <ul className="space-y-1 text-sm">
            {conflicts.map(({ a, b }) => (
              <li key={`${a.id}-${b.id}`}>
                <strong>{a.property.name}</strong> :{" "}
                <Link className="underline" href={`/reservations/${a.id}`}>
                  {SOURCE_LABEL[a.source as Source]} {formatDateFR(a.startDate, false)} → {formatDateFR(a.endDate, false)}
                </Link>{" "}
                chevauche{" "}
                <Link className="underline" href={`/reservations/${b.id}`}>
                  {SOURCE_LABEL[b.source as Source]} {formatDateFR(b.startDate, false)} → {formatDateFR(b.endDate, false)}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-red-800">Contactez rapidement l'une des plateformes pour annuler ou déplacer un des séjours.</p>
        </div>
      )}
      {broken.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="mb-1 font-semibold">Synchronisation à vérifier</div>
          <ul className="space-y-0.5">
            {broken.map((f) => (
              <li key={f.id}>
                <Link className="underline" href={`/logements/${f.propertyId}`}>
                  {f.property.name} · {SOURCE_LABEL[f.platform as Source]}
                </Link>{" "}
                — {f.lastStatus === "ERROR" ? f.lastError : "aucune synchro réussie depuis plus de 3 h"} (dernier succès : {formatDateTimeFR(f.lastSuccessAt)})
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function SyncButton({ returnTo }: { returnTo: string }) {
  return (
    <form action={syncNow}>
      <input type="hidden" name="returnTo" value={returnTo} />
      <SubmitButton className="btn-secondary" pendingText="Synchronisation…">⟳ Synchroniser maintenant</SubmitButton>
    </form>
  );
}

export const next7 = () => {
  const t = todayISO();
  return { today: t, in7: addDays(t, 7) };
};
