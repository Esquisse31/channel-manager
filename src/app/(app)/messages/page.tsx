import { db } from "@/lib/db";
import { TEMPLATE_VARIABLES } from "@/lib/templates";
import { deleteTemplate, saveTemplate } from "@/app/actions";
import { ConfirmButton, CopyButton, SubmitButton } from "@/components/client";
import { Flash, PageHeader, sp, type SearchParams } from "@/components/ui";

export default async function MessagesPage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const templates = await db.messageTemplate.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
  return (
    <>
      <PageHeader title="Modèles de messages" />
      <Flash ok={sp(q.ok)} err={sp(q.err)} />
      <div className="card mb-5 text-sm">
        <p className="mb-2 text-slate-600">
          Variables disponibles (remplacées automatiquement depuis la fiche d'une réservation, bouton « Copier ») :
        </p>
        <div className="flex flex-wrap gap-1.5">
          {TEMPLATE_VARIABLES.map((v) => (
            <CopyButton key={v.key} text={`{${v.key}}`} label={`{${v.key}}`} className="chip cursor-pointer bg-slate-100 font-mono text-slate-700 hover:bg-slate-200" />
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {templates.map((t) => (
          <form key={t.id} action={saveTemplate} className="card space-y-2">
            <input type="hidden" name="id" value={t.id} />
            <input name="name" defaultValue={t.name} className="input font-medium" />
            <textarea name="body" defaultValue={t.body} rows={9} className="input font-mono text-xs leading-relaxed" />
            <div className="flex justify-between gap-2">
              <SubmitButton className="btn-secondary">Enregistrer</SubmitButton>
              <ConfirmButton formAction={deleteTemplate} message="Supprimer ce modèle ?" className="btn text-red-700 hover:bg-red-50">Supprimer</ConfirmButton>
            </div>
          </form>
        ))}
        <form action={saveTemplate} className="card space-y-2 border-dashed">
          <input name="name" placeholder="Nom du nouveau modèle" required className="input" />
          <textarea name="body" rows={6} placeholder="Bonjour {prénom}, …" className="input font-mono text-xs" />
          <SubmitButton>+ Ajouter le modèle</SubmitButton>
        </form>
      </div>
    </>
  );
}
