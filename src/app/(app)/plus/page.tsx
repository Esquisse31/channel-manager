import Link from "next/link";
import { logout } from "../../actions";
import { PageHeader } from "@/components/ui";

export default function MorePage() {
  const links = [
    { href: "/calendrier", label: "Calendrier du mois" },
    { href: "/tarifs", label: "Tarifs conseillés" },
    { href: "/statistiques", label: "Statistiques (occupation, revenus)" },
    { href: "/emails", label: "E-mails automatiques (noms et montants)" },
    { href: "/messages", label: "Modèles de messages" },
    { href: "/logements", label: "Logements & synchronisation" },
    { href: "/export", label: "Export CSV (comptabilité)" },
  ];
  return (
    <>
      <PageHeader title="Plus" />
      <div className="card divide-y divide-slate-100 p-0">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="flex items-center justify-between px-4 py-3.5 text-sm">
            {l.label} <span className="text-slate-400">›</span>
          </Link>
        ))}
        <form action={logout}>
          <button className="w-full px-4 py-3.5 text-left text-sm text-red-700">Se déconnecter</button>
        </form>
      </div>
    </>
  );
}
