"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { addDays, diffDays, formatDateFR, weekdayMon0 } from "@/lib/dates";
import { SOURCE_STYLE, type Source } from "@/lib/constants";
import { stayLabel, type BoardProperty, type BoardStay, type BoardTemplate } from "@/lib/board";
import { quickCreate } from "@/app/actions";
import { StayPanel, NewStayPanel } from "./panel";

const W = 44; // largeur d'un jour en pixels
const ROW_H = 52;
const DAY_LETTERS = ["L", "M", "M", "J", "V", "S", "D"];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

const eurShort = (n: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

function barClass(s: BoardStay) {
  if (s.conflict) return "bg-red-600 text-white ring-2 ring-red-800";
  if (s.importedBlock || s.echo) return "border border-dashed border-slate-300 bg-slate-100 text-slate-500";
  if (s.source === "BLOCK") return "bg-slate-500 text-white bg-[repeating-linear-gradient(135deg,transparent,transparent_6px,rgba(255,255,255,.15)_6px,rgba(255,255,255,.15)_12px)]";
  return `${SOURCE_STYLE[s.source as Source].dot} text-white`;
}

type Selection = { pid: number; a: string; b: string | null };
type Panel = { kind: "stay"; id: number } | { kind: "new"; pid: number; start: string; end: string } | null;

export function PlanningBoard({
  start,
  days,
  today,
  properties,
  stays,
  templates,
  prices = {},
  basePrices = {},
}: {
  start: string;
  days: number;
  today: string;
  properties: BoardProperty[];
  stays: BoardStay[];
  templates: BoardTemplate[];
  prices?: Record<number, Record<string, number>>;
  basePrices?: Record<number, number>;
}) {
  const dates = useMemo(() => Array.from({ length: days }, (_, i) => addDays(start, i)), [start, days]);
  const end = dates[dates.length - 1];
  const [sel, setSel] = useState<Selection | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSel(null);
        setPanel(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Plage sélectionnée (nuits), dans l'ordre.
  const range = sel ? (() => {
    const other = sel.b ?? hover ?? sel.a;
    return sel.a <= other ? [sel.a, other] : [other, sel.a];
  })() : null;

  function clickDay(pid: number, day: string) {
    if (!sel || sel.pid !== pid || sel.b) {
      setSel({ pid, a: day, b: null });
      setPanel(null);
      return;
    }
    setSel({ ...sel, b: day });
  }

  const selDone = sel && sel.b && range ? { pid: sel.pid, startDate: range[0], endDate: addDays(range[1], 1), nights: diffDays(range[0], range[1]) + 1 } : null;
  const selProperty = selDone ? properties.find((p) => p.id === selDone.pid) : null;

  function block() {
    if (!selDone) return;
    startTransition(async () => {
      const r = await quickCreate({ propertyId: selDone.pid, source: "BLOCK", startDate: selDone.startDate, endDate: selDone.endDate });
      setToast(r.ok ? { text: `${r.message} Airbnb et Booking seront prévenus à leur prochaine lecture.` } : { text: r.error, error: true });
      if (r.ok) setSel(null);
    });
  }

  const openStay = stays.find((s) => panel?.kind === "stay" && s.id === panel.id);

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="min-w-max">
          {/* En-tête : jours */}
          <div className="sticky top-0 z-20 flex border-b border-slate-200 bg-white">
            <div className="sticky left-0 z-30 flex w-24 shrink-0 items-end border-r border-slate-200 bg-white px-3 pb-1.5 text-xs font-medium text-slate-500 sm:w-44">
              Logements
            </div>
            {dates.map((d, i) => {
              const wd = weekdayMon0(d);
              const isToday = d === today;
              const showMonth = i === 0 || d.endsWith("-01");
              return (
                <div key={d} style={{ width: W }} className={`shrink-0 border-r border-slate-100 pb-1 pt-1 text-center ${wd >= 5 ? "bg-slate-50" : ""}`}>
                  <div className="h-4 text-[10px] font-semibold uppercase text-slate-400">{showMonth ? MONTHS[Number(d.slice(5, 7)) - 1] : ""}</div>
                  <div className="text-[10px] text-slate-400">{DAY_LETTERS[wd]}</div>
                  <div className={`mx-auto flex h-6 w-6 items-center justify-center rounded-full text-xs ${isToday ? "bg-slate-900 font-semibold text-white" : "text-slate-700"}`}>
                    {Number(d.slice(8))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Lignes : une par logement */}
          {properties.map((p) => {
            const rowStays = stays.filter((s) => s.propertyId === p.id && s.startDate <= end && s.endDate > start);
            const selectedHere = sel?.pid === p.id && range;
            return (
              <div key={p.id} className="flex border-b border-slate-100 last:border-0">
                <div className="sticky left-0 z-10 flex w-24 shrink-0 flex-col justify-center border-r border-slate-200 bg-white px-3 sm:w-44">
                  <div className="truncate text-sm font-medium" title={p.name}>{p.name}</div>
                </div>
                <div className="relative" style={{ width: days * W, height: ROW_H }} onMouseLeave={() => setHover(null)}>
                  {/* Cases des jours (cliquables) */}
                  <div className="absolute inset-0 flex">
                    {dates.map((d) => {
                      const inSel = selectedHere && d >= range![0] && d <= range![1];
                      return (
                        <button
                          key={d}
                          type="button"
                          aria-label={`${p.name}, ${formatDateFR(d)}${prices[p.id]?.[d] != null ? `, prix conseillé ${prices[p.id][d]} €` : ""}`}
                          onClick={() => clickDay(p.id, d)}
                          onMouseEnter={() => setHover(d)}
                          style={{ width: W }}
                          className={`flex h-full shrink-0 items-end justify-center border-r border-slate-100 pb-1 transition-colors ${inSel ? "bg-amber-200/70" : weekdayMon0(d) >= 5 ? "bg-slate-50 hover:bg-amber-50" : "hover:bg-amber-50"} ${d === today ? "border-l-2 border-l-slate-900/30" : ""}`}
                        >
                          {prices[p.id]?.[d] != null && (
                            <span
                              className={`text-[10px] tabular-nums ${prices[p.id][d] < (basePrices[p.id] ?? 0) ? "text-emerald-700" : prices[p.id][d] > (basePrices[p.id] ?? Infinity) ? "text-amber-700" : "text-slate-400"}`}
                              title="Prix conseillé (voir Tarifs)"
                            >
                              {prices[p.id][d]}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {/* Séjours */}
                  {rowStays.map((s) => {
                    const from = diffDays(start, s.startDate) + 0.5;
                    const to = diffDays(start, s.endDate) + 0.5;
                    const left = Math.max(0, from) * W;
                    const right = Math.min(days, to) * W;
                    if (right <= left) return null;
                    const label = stayLabel(s);
                    const detail = [`${s.nights} n.`, s.amount != null ? eurShort(s.amount) : null,s.guestsCount ? `${s.guestsCount} pers.` : null].filter(Boolean).join(" · ");
                    const thin = s.importedBlock || s.echo;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSel(null);
                          setPanel({ kind: "stay", id: s.id });
                        }}
                        title={`${label} — ${formatDateFR(s.startDate)} → ${formatDateFR(s.endDate)} (${s.nights} nuits)`}
                        className={`absolute flex items-center gap-1.5 overflow-hidden whitespace-nowrap px-2 text-left text-xs font-medium shadow-sm transition hover:brightness-110 ${barClass(s)} ${from >= 0 ? "rounded-l-lg" : ""} ${to <= days ? "rounded-r-lg" : ""} ${panel?.kind === "stay" && panel.id === s.id ? "outline outline-2 outline-offset-1 outline-slate-900" : ""}`}
                        style={{ left: left + 1, width: right - left - 2, top: thin ? 30 : 7, height: thin ? 16 : 38 }}
                      >
                        {s.conflict && <span aria-hidden>⚠</span>}
                        <span className="truncate">{label}</span>
                        {!thin && <span className="truncate font-normal opacity-85">{detail}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Légende */}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        {[
          [SOURCE_STYLE.AIRBNB.dot, "Airbnb"],
          [SOURCE_STYLE.BOOKING.dot, "Booking"],
          [SOURCE_STYLE.DIRECT.dot, "Directe"],
          ["bg-slate-500", "Blocage"],
          ["border border-dashed border-slate-300 bg-slate-100", "Indispo. importée / écho"],
          ["bg-red-600", "Double réservation"],
        ].map(([c, l]) => (
          <span key={l} className="flex items-center gap-1.5"><span className={`h-2.5 w-4 rounded ${c}`} />{l}</span>
        ))}
      </div>

      {/* Barre d'action de la sélection */}
      {sel && (
        <div className="fixed inset-x-3 bottom-20 z-40 mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-3 shadow-xl md:bottom-6">
          {selDone && selProperty ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1 text-sm">
                <div className="font-medium">{selProperty.name}</div>
                <div className="text-slate-600">
                  {formatDateFR(selDone.startDate, false)} → {formatDateFR(selDone.endDate, false)} · {selDone.nights} nuit{selDone.nights > 1 ? "s" : ""}
                </div>
              </div>
              <button className="btn-secondary" disabled={pending} onClick={block}>{pending ? "…" : "Bloquer"}</button>
              <button
                className="btn-primary"
                onClick={() => {
                  setPanel({ kind: "new", pid: selDone.pid, start: selDone.startDate, end: selDone.endDate });
                  setSel(null);
                }}
              >
                Réservation directe
              </button>
              <button className="btn px-2 text-slate-500 hover:bg-slate-100" onClick={() => setSel(null)} aria-label="Annuler la sélection">✕</button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 text-sm">
              <span>
                Arrivée le <strong>{formatDateFR(sel.a, false)}</strong> — cliquez maintenant sur la <strong>dernière nuit</strong> (le même jour pour une seule nuit).
              </span>
              <button className="btn px-2 text-slate-500 hover:bg-slate-100" onClick={() => setSel(null)} aria-label="Annuler la sélection">✕</button>
            </div>
          )}
        </div>
      )}

      {toast && (
        <div className={`fixed inset-x-3 top-4 z-50 mx-auto max-w-md rounded-lg px-4 py-3 text-sm shadow-lg ${toast.error ? "bg-red-600 text-white" : "bg-slate-900 text-white"}`}>
          {toast.text}
        </div>
      )}

      {panel && (
        <>
          <div className="fixed inset-0 z-40 bg-slate-900/20" onClick={() => setPanel(null)} />
          <aside className="fixed inset-y-0 right-0 z-50 flex w-full flex-col bg-white shadow-2xl sm:w-[440px]">
            {panel.kind === "stay" && openStay ? (
              <StayPanel
                key={openStay.id}
                stay={openStay}
                property={properties.find((p) => p.id === openStay.propertyId)!}
                templates={templates}
                onClose={() => setPanel(null)}
                onToast={setToast}
              />
            ) : panel.kind === "new" ? (
              <NewStayPanel
                property={properties.find((p) => p.id === panel.pid)!}
                startDate={panel.start}
                endDate={panel.end}
                onClose={() => setPanel(null)}
                onCreated={(id) => setPanel({ kind: "stay", id })}
                onToast={setToast}
              />
            ) : null}
          </aside>
        </>
      )}
    </>
  );
}
