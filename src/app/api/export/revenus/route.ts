import { loadStays } from "@/lib/stays";
import { revenueByMonth } from "@/lib/stats";
import { csvResponse, toCsv } from "@/lib/csv";
import { formatMonthFR } from "@/lib/dates";
import { SOURCE_LABEL, type Source } from "@/lib/constants";

export async function GET(req: Request) {
  const year = Number(new URL(req.url).searchParams.get("year")) || new Date().getFullYear();
  const { stays } = await loadStays({ from: `${year - 1}-11-01`, to: `${year + 1}-02-01` });
  const months = revenueByMonth(stays, year);
  const sources: Source[] = ["AIRBNB", "BOOKING", "DIRECT"];
  const rows: (string | number)[][] = [];
  for (const m of months) {
    for (const s of sources) {
      const r = m.bySource[s];
      if (r) rows.push([formatMonthFR(m.month), SOURCE_LABEL[s], r.count, r.nights, r.gross, r.commission, r.net]);
    }
    rows.push([formatMonthFR(m.month), "TOTAL", m.total.count, m.total.nights, m.total.gross, m.total.commission, m.total.net]);
  }
  const t = months.reduce((a, m) => ({ c: a.c + m.total.count, n: a.n + m.total.nights, g: a.g + m.total.gross, k: a.k + m.total.commission, net: a.net + m.total.net }), { c: 0, n: 0, g: 0, k: 0, net: 0 });
  rows.push([`Année ${year}`, "TOTAL", t.c, t.n, t.g, t.k, t.net]);
  return csvResponse(`revenus_${year}.csv`, toCsv(["Mois", "Plateforme", "Séjours", "Nuits", "Brut (€)", "Commissions (€)", "Net (€)"], rows));
}
