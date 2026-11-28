"use client";

import { useState } from "react";
import { CopyButton } from "./client";

/** Petit menu "Messages" : chaque modèle, rempli pour ce séjour, à copier en un clic. */
export function MessageMenu({ messages }: { messages: { name: string; text: string }[] }) {
  const [open, setOpen] = useState(false);
  if (!messages.length) return null;
  return (
    <div className="relative">
      <button type="button" className="btn-secondary py-1 text-xs" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        💬 Messages ▾
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <ul className="absolute left-0 z-40 mt-1 w-64 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
            {messages.map((m) => (
              <li key={m.name} className="flex items-center justify-between gap-2 rounded px-2 py-1.5 text-sm hover:bg-slate-50">
                <span className="truncate">{m.name}</span>
                <CopyButton text={m.text} className="btn-secondary shrink-0 py-0.5 text-xs" />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
