"use client";

import { useRouter } from "next/navigation";

/** Choix Mois / Frise, retenu dans un cookie pour les prochaines visites. */
export function ViewToggle({ current, hrefs }: { current: "mois" | "frise"; hrefs: { mois: string; frise: string } }) {
  const router = useRouter();
  const choose = (v: "mois" | "frise") => {
    document.cookie = `cm_view=${v}; path=/; max-age=31536000; samesite=lax`;
    router.push(hrefs[v]);
  };
  return (
    <div className="inline-flex rounded-lg bg-slate-100 p-1" role="tablist" aria-label="Vue du planning">
      {(["mois", "frise"] as const).map((v) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={current === v}
          onClick={() => choose(v)}
          className={`rounded-md px-3 py-1.5 text-sm transition ${current === v ? "bg-white font-semibold text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
        >
          {v === "mois" ? "📅 Mois" : "▤ Frise"}
        </button>
      ))}
    </div>
  );
}
