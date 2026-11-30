import { redirect } from "next/navigation";
import { sp, type SearchParams } from "@/components/ui";

// L'ancien calendrier du mois est désormais la vue « Mois » du planning.
export default async function CalendarRedirect({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const params = new URLSearchParams({ v: "mois" });
  if (sp(q.m)) params.set("m", sp(q.m));
  if (sp(q.p)) params.set("p", sp(q.p));
  for (const k of ["ok", "err"]) if (sp(q[k])) params.set(k, sp(q[k]));
  redirect(`/planning?${params}`);
}
