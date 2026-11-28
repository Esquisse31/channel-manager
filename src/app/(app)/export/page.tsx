import { todayISO } from "@/lib/dates";
import { PageHeader } from "@/components/ui";

export default function ExportPage() {
  const today = todayISO();
  const year = today.slice(0, 4);
  return (
    <>
      <PageHeader title="Export CSV" />
      <p className="mb-5 max-w-2xl text-sm text-slate-600">
        Les fichiers s'ouvrent directement dans Excel, Numbers ou LibreOffice (séparateur « ; », virgule décimale).
        Les commissions non saisies sont calculées avec le taux par défaut du logement.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <form action="/api/export/reservations" method="get" className="card space-y-3">
          <h2 className="font-semibold">Réservations</h2>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Arrivées à partir du</label><input type="date" name="from" defaultValue={`${year}-01-01`} className="input" /></div>
            <div><label className="label">Jusqu'au (exclu)</label><input type="date" name="to" defaultValue={`${Number(year) + 1}-01-01`} className="input" /></div>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="cancelled" value="1" /> Inclure les annulées</label>
          <button className="btn-primary">Télécharger le CSV</button>
        </form>
        <form action="/api/export/revenus" method="get" className="card space-y-3">
          <h2 className="font-semibold">Revenus par mois et par plateforme</h2>
          <div><label className="label">Année</label><input type="number" name="year" defaultValue={year} className="input w-32" /></div>
          <button className="btn-primary">Télécharger le CSV</button>
        </form>
      </div>
    </>
  );
}
