import Link from "next/link";
import { db } from "@/lib/db";
import { formatDateTimeFR } from "@/lib/dates";
import { SOURCE_LABEL, type Source } from "@/lib/constants";
import { createProperty } from "@/app/actions";
import { SyncButton } from "@/components/alerts";
import { SubmitButton } from "@/components/client";
import { Flash, PageHeader, sp, type SearchParams } from "@/components/ui";

export default async function PropertiesPage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const properties = await db.property.findMany({ orderBy: { id: "asc" }, include: { feeds: true } });
  return (
    <>
      <PageHeader title="Logements & synchronisation">
        <SyncButton returnTo="/logements" />
      </PageHeader>
      <Flash ok={sp(q.ok)} err={sp(q.err)} />
      <div className="grid gap-4 md:grid-cols-2">
        {properties.map((p) => (
          <Link key={p.id} href={`/logements/${p.id}`} className="card block hover:border-slate-300">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-semibold">{p.name}</h2>
                <p className="text-sm text-slate-500">{p.address || "Adresse non renseignée"} · {p.capacity} pers.</p>
              </div>
              <span className="text-slate-400">›</span>
            </div>
            <ul className="mt-3 space-y-1 text-sm">
              {(["AIRBNB", "BOOKING"] as const).map((pl) => {
                const f = p.feeds.find((x) => x.platform === pl);
                return (
                  <li key={pl} className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${!f ? "bg-slate-300" : f.lastStatus === "OK" ? "bg-emerald-500" : f.lastStatus === "ERROR" ? "bg-red-500" : "bg-amber-400"}`} />
                    <span className="w-16">{SOURCE_LABEL[pl as Source]}</span>
                    <span className="text-slate-500">
                      {!f ? "URL iCal à ajouter" : f.lastStatus === "ERROR" ? `Erreur — ${formatDateTimeFR(f.lastSyncAt)}` : `OK — ${formatDateTimeFR(f.lastSuccessAt)}`}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Link>
        ))}
      </div>

      <details className="card mt-6">
        <summary className="cursor-pointer font-medium">+ Ajouter un logement</summary>
        <form action={createProperty} className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2"><label className="label">Nom</label><input name="name" required className="input" /></div>
          <div><label className="label">Capacité (personnes)</label><input type="number" name="capacity" min={1} defaultValue={2} className="input" /></div>
          <div className="sm:col-span-3"><label className="label">Adresse</label><input name="address" className="input" /></div>
          <div><SubmitButton>Créer</SubmitButton></div>
        </form>
      </details>
    </>
  );
}
