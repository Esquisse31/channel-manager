"use client";

import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { formatDateFR } from "@/lib/dates";
import { SOURCE_LABEL, type Source } from "@/lib/constants";
import { fillTemplate, templateValues } from "@/lib/templates";
import type { BoardProperty, BoardStay, BoardTemplate } from "@/lib/board";
import { stayLabel } from "@/lib/board";
import { quickCreate, quickDelete, quickSave, type QuickResult } from "@/app/actions";
import { CopyButton } from "@/components/client";
import { SourceBadge } from "@/components/ui";

const eur = (n: number | null) => (n == null ? "—" : new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n));

type Toast = (t: { text: string; error?: boolean }) => void;

function PanelHeader({ title, onClose, children }: { title: string; onClose: () => void; children?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
      <div className="min-w-0">
        <h2 className="truncate text-lg font-semibold">{title}</h2>
        {children}
      </div>
      <button onClick={onClose} className="btn -mr-2 px-2 text-slate-500 hover:bg-slate-100" aria-label="Fermer">✕</button>
    </div>
  );
}

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="block">
    <span className="label">{label}</span>
    {children}
  </label>
);

export function StayPanel({
  stay: s,
  property,
  templates,
  onClose,
  onToast,
}: {
  stay: BoardStay;
  property: BoardProperty;
  templates: BoardTemplate[];
  onClose: () => void;
  onToast: Toast;
}) {
  const [state, action, saving] = useActionState<QuickResult | null, FormData>(quickSave, null);
  const [deleting, startDelete] = useTransition();
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (state) setDirty(false);
  }, [state]);

  const isBlock = s.source === "BLOCK";
  const guestStay = !isBlock && !s.importedBlock && !s.echo;
  const values = templateValues(s, property);
  const phone = s.phone || "";

  return (
    <>
      <PanelHeader title={stayLabel(s)} onClose={onClose}>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <SourceBadge source={s.source} isBlock={s.importedBlock} />
          <span>{property.name}</span>
        </div>
      </PanelHeader>

      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
        <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-sm">
          <div><div className="text-xs text-slate-500">Arrivée</div><div className="font-medium">{formatDateFR(s.startDate, false)}</div><div className="text-xs text-slate-500">{property.checkInTime}</div></div>
          <div><div className="text-xs text-slate-500">Départ</div><div className="font-medium">{formatDateFR(s.endDate, false)}</div><div className="text-xs text-slate-500">{property.checkOutTime}</div></div>
          <div><div className="text-xs text-slate-500">Durée</div><div className="font-medium">{s.nights} nuit{s.nights > 1 ? "s" : ""}</div>{s.amount != null && <div className="text-xs text-slate-500">{eur(s.amount)}</div>}</div>
        </div>

        {s.conflict && (
          <p className="rounded-lg border-2 border-red-500 bg-red-50 p-3 text-sm text-red-900">
            <strong>Double réservation :</strong> ce séjour chevauche un autre séjour de ce logement. Contactez une des plateformes pour régler le problème.
          </p>
        )}
        {(s.importedBlock || s.echo) && (
          <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
            {s.echo
              ? "Dates renvoyées par la plateforme (copie d'un séjour existant) : ignorées dans les alertes et les statistiques."
              : "Dates indisponibles sur Airbnb. Pour bloquer sur les deux plateformes, bloquez depuis le planning de l'application."}
          </p>
        )}

        {guestStay && (
          <div className="flex flex-wrap gap-2">
            {phone && <a href={`tel:${phone.replace(/\s/g, "")}`} className="btn-secondary">📞 Appeler</a>}
            {phone && <a href={`sms:${phone.replace(/\s/g, "")}`} className="btn-secondary">💬 SMS</a>}
            {s.email && <a href={`mailto:${s.email}`} className="btn-secondary">✉️ Email</a>}
            {s.platformUrl && <a href={s.platformUrl} target="_blank" rel="noreferrer" className="btn-secondary">Voir sur {SOURCE_LABEL[s.source as Source]} ↗</a>}
          </div>
        )}

        {!s.importedBlock && !s.echo && (
          <form action={action} onChange={() => setDirty(true)} className="space-y-3">
            <input type="hidden" name="id" value={s.id} />
            {isBlock ? (
              <>
                <Field label="Motif"><input name="reason" defaultValue={s.summary} placeholder="Travaux, usage perso…" className="input" /></Field>
                <Field label="Notes"><textarea name="notes" defaultValue={s.notes} rows={3} className="input" /></Field>
              </>
            ) : (
              <>
                <Field label="Nom du voyageur"><input name="guestName" defaultValue={s.guestName} className="input" autoComplete="off" /></Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={s.phoneLast4 && !s.phone ? `Téléphone (finit par ${s.phoneLast4})` : "Téléphone"}>
                    <input name="phone" type="tel" defaultValue={s.phone} className="input" />
                  </Field>
                  <Field label="Voyageurs"><input name="guestsCount" type="number" min={1} defaultValue={s.guestsCount ?? ""} className="input" /></Field>
                </div>
                <Field label="Email"><input name="email" type="email" defaultValue={s.email} className="input" /></Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Montant payé (€)"><input name="amount" inputMode="decimal" defaultValue={s.amount ?? ""} className="input" /></Field>
                  <Field label="Commission (€)">
                    <input name="commission" inputMode="decimal" defaultValue={s.commission ?? ""} placeholder={s.amount != null ? `${s.commissionEff.toFixed(2)} (auto)` : "auto"} className="input" />
                  </Field>
                </div>
                {s.amount != null && <p className="text-sm">Net : <strong>{eur(s.amount - s.commissionEff)}</strong></p>}
                <Field label="Notes"><textarea name="notes" defaultValue={s.notes} rows={3} className="input" /></Field>
              </>
            )}
            <div className="flex items-center gap-3">
              <button className="btn-primary" disabled={saving}>{saving ? "Enregistrement…" : "Enregistrer"}</button>
              {!dirty && state && <span className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-700"}`}>{state.ok ? state.message : state.error}</span>}
              {dirty && <span className="text-xs text-amber-700">Modifications non enregistrées</span>}
            </div>
          </form>
        )}

        {guestStay && templates.length > 0 && (
          <section>
            <h3 className="mb-2 text-sm font-semibold">Messages</h3>
            <ul className="space-y-2">
              {templates.map((t) => {
                const text = fillTemplate(t.body, values);
                return (
                  <li key={t.id} className="rounded-lg border border-slate-200">
                    <details>
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm">
                        <span className="font-medium">{t.name}</span>
                        <span onClick={(e) => e.stopPropagation()}><CopyButton text={text} className="btn-secondary py-1 text-xs" /></span>
                      </summary>
                      <pre className="whitespace-pre-wrap border-t border-slate-100 px-3 py-2 font-sans text-xs text-slate-600">{text}</pre>
                    </details>
                  </li>
                );
              })}
            </ul>
            {!s.guestName && <p className="mt-2 text-xs text-amber-700">Renseignez le nom du voyageur pour compléter {"{prénom}"}.</p>}
          </section>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-5 py-3">
        <Link href={`/reservations/${s.id}`} className="text-sm text-slate-600 underline">Fiche complète (dates, ménage…)</Link>
        {s.manual && (
          <button
            className="btn-danger"
            disabled={deleting}
            onClick={() => {
              if (!confirm(isBlock ? "Supprimer ce blocage ? Les dates redeviendront disponibles." : "Supprimer cette réservation ?")) return;
              startDelete(async () => {
                const r = await quickDelete(s.id);
                onToast(r.ok ? { text: r.message ?? "Supprimé." } : { text: r.error, error: true });
                if (r.ok) onClose();
              });
            }}
          >
            Supprimer
          </button>
        )}
      </div>
    </>
  );
}

export function NewStayPanel({
  property,
  startDate,
  endDate,
  onClose,
  onCreated,
  onToast,
}: {
  property: BoardProperty;
  startDate: string;
  endDate: string;
  onClose: () => void;
  onCreated: (id: number) => void;
  onToast: Toast;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const num = (v: FormDataEntryValue | null) => {
    const s = String(v ?? "").replace(/\s|€/g, "").replace(",", ".");
    return s === "" || !Number.isFinite(Number(s)) ? null : Number(s);
  };

  return (
    <>
      <PanelHeader title="Nouvelle réservation directe" onClose={onClose}>
        <p className="mt-1 text-sm text-slate-600">
          {property.name} · {formatDateFR(startDate, false)} → {formatDateFR(endDate, false)}
        </p>
      </PanelHeader>
      <form
        className="flex-1 space-y-3 overflow-y-auto px-5 py-4"
        action={(fd) =>
          start(async () => {
            setError("");
            const r = await quickCreate({
              propertyId: property.id,
              source: "DIRECT",
              startDate,
              endDate,
              guestName: String(fd.get("guestName") ?? ""),
              guestsCount: num(fd.get("guestsCount")),
              phone: String(fd.get("phone") ?? ""),
              amount: num(fd.get("amount")),
              notes: String(fd.get("notes") ?? ""),
            });
            if (!r.ok) return setError(r.error);
            onToast({ text: `${r.message} Les dates seront bloquées sur Airbnb et Booking.` });
            onCreated(r.id!);
          })
        }
      >
        <Field label="Nom du voyageur"><input name="guestName" required autoFocus className="input" autoComplete="off" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Téléphone"><input name="phone" type="tel" className="input" /></Field>
          <Field label="Voyageurs"><input name="guestsCount" type="number" min={1} className="input" /></Field>
        </div>
        <Field label="Montant (€)"><input name="amount" inputMode="decimal" className="input" /></Field>
        <Field label="Notes"><textarea name="notes" rows={3} className="input" /></Field>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button className="btn-primary w-full" disabled={pending}>{pending ? "Ajout…" : "Ajouter la réservation"}</button>
      </form>
    </>
  );
}
