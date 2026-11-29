import Link from "next/link";
import { db } from "@/lib/db";
import { inboundEmailKey } from "@/lib/auth";
import { publicUrl } from "@/lib/tokens";
import { formatDateTimeFR } from "@/lib/dates";
import { retryEmails } from "@/app/actions";
import { CopyButton, SubmitButton } from "@/components/client";
import { Flash, PageHeader, SourceBadge, sp, type SearchParams } from "@/components/ui";

const STATUS: Record<string, { label: string; cls: string }> = {
  APPLIED: { label: "Appliqué", cls: "bg-emerald-100 text-emerald-800" },
  PENDING: { label: "En attente", cls: "bg-amber-100 text-amber-800" },
  UNREADABLE: { label: "Non lu", cls: "bg-red-100 text-red-800" },
  IGNORED: { label: "Ignoré", cls: "bg-slate-100 text-slate-600" },
};

function script(url: string, key: string) {
  return `// Channel Manager : envoie les e-mails Airbnb et Booking à votre application.
// Il ne lit QUE les e-mails de airbnb.com et booking.com.
const APP_URL = "${url}/api/inbound-email";
const KEY = "${key}";
const LABEL = "Channel Manager";

function verifierReservations(jours) {
  const label = GmailApp.getUserLabelByName(LABEL) || GmailApp.createLabel(LABEL);
  const requete = 'from:(airbnb.com OR booking.com) newer_than:' + (jours || 30) + 'd -label:"' + LABEL + '"';
  const fils = GmailApp.search(requete, 0, 30);
  fils.forEach(function (fil) {
    let ok = true;
    fil.getMessages().forEach(function (m) {
      try {
        const rep = UrlFetchApp.fetch(APP_URL, {
          method: "post",
          contentType: "application/json",
          muteHttpExceptions: true,
          payload: JSON.stringify({
            key: KEY,
            messageId: m.getId(),
            from: m.getFrom(),
            subject: m.getSubject(),
            date: m.getDate().toISOString(),
            body: m.getPlainBody(),
          }),
        });
        if (rep.getResponseCode() >= 300) ok = false;
      } catch (e) {
        ok = false;
      }
    });
    if (ok) fil.addLabel(label);
  });
}

// À lancer UNE fois : installe la vérification automatique toutes les 10 minutes
// et récupère les réservations des 4 derniers mois.
function installer() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("verifierReservations").timeBased().everyMinutes(10).create();
  verifierReservations(120);
}
`;
}

export default async function EmailsPage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const [key, emails] = await Promise.all([
    inboundEmailKey(),
    db.inboundEmail.findMany({ where: { status: { not: "IGNORED" } }, orderBy: { receivedAt: "desc" }, take: 50 }),
  ]);
  const code = script(publicUrl(), key);
  const isLocal = publicUrl().includes("localhost");

  return (
    <>
      <PageHeader title="E-mails automatiques" />
      <Flash ok={sp(q.ok)} err={sp(q.err)} />

      <p className="mb-5 max-w-3xl text-sm text-slate-600">
        Les calendriers iCal ne donnent ni le nom du voyageur ni le prix. Ces informations sont dans les e-mails de confirmation
        qu'Airbnb (et Booking) vous envoient. Un petit script installé dans <strong>votre Gmail</strong> les transmet à l'application
        toutes les 10 minutes, qui complète alors automatiquement <strong>nom, nombre de voyageurs, montant et commission</strong>.
        Seuls les e-mails d'airbnb.com et booking.com sont lus, et l'application n'en garde qu'un résumé.
      </p>

      {isLocal && (
        <p className="mb-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Cette page doit être utilisée depuis la version <strong>en ligne</strong> de l'application : Google ne peut pas joindre votre ordinateur.
        </p>
      )}

      <section className="card mb-6 space-y-3">
        <h2 className="font-semibold">Installation (une seule fois, 5 minutes)</h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>Ouvrez <a className="underline" href="https://script.google.com/home/projects/create" target="_blank" rel="noreferrer">script.google.com</a> avec votre compte Gmail : un nouveau projet s'ouvre.</li>
          <li>Effacez tout le texte de l'éditeur, puis collez le script ci-dessous (bouton « Copier le script »).</li>
          <li>Cliquez sur l'icône <strong>💾 Enregistrer</strong>.</li>
          <li>En haut, dans la liste des fonctions, choisissez <strong>installer</strong>, puis cliquez sur <strong>▶ Exécuter</strong>.</li>
          <li>Google demande l'autorisation : <strong>Examiner les autorisations</strong> → votre compte → <strong>Paramètres avancés</strong> → <strong>Accéder au projet (non sécurisé)</strong> → <strong>Autoriser</strong>. (« Non sécurisé » signifie seulement que ce script personnel n'a pas été vérifié par Google.)</li>
          <li>C'est tout. Les réservations des 4 derniers mois arrivent dans le tableau ci-dessous en quelques secondes, puis les nouvelles toutes les 10 minutes.</li>
        </ol>
        <div className="flex items-center justify-between gap-2 pt-2">
          <span className="text-xs text-slate-500">Le script contient une clé secrète propre à votre application : ne le partagez pas.</span>
          <CopyButton text={code} label="Copier le script" className="btn-primary" />
        </div>
        <details>
          <summary className="cursor-pointer text-sm text-slate-600">Voir le script</summary>
          <pre className="mt-2 max-h-96 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">{code}</pre>
        </details>
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="font-semibold">E-mails reçus</h2>
          <form action={retryEmails}>
            <SubmitButton className="btn-secondary py-1.5 text-xs" pendingText="…">Retenter les « en attente »</SubmitButton>
          </form>
        </div>
        {emails.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
            Aucun e-mail reçu pour l'instant. Une fois le script installé, ils apparaîtront ici.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-sm">
            {emails.map((e) => {
              const st = STATUS[e.status] ?? STATUS.IGNORED;
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
                  <span className="w-32 shrink-0 text-xs text-slate-500">{formatDateTimeFR(e.receivedAt)}</span>
                  {e.platform && <SourceBadge source={e.platform} />}
                  <span className="min-w-0 flex-1 truncate">{e.subject}</span>
                  <span className={`chip ${st.cls}`}>{st.label}</span>
                  <span className="w-full text-xs text-slate-500 sm:w-auto">
                    {e.message}
                    {e.reservationId && (
                      <>
                        {" "}
                        <Link className="underline" href={`/reservations/${e.reservationId}`}>Voir</Link>
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
