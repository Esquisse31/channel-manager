import { BottomNav, Sidebar } from "@/components/nav";
import { logout } from "../actions";

export const dynamic = "force-dynamic";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const logoutButton = (
    <form action={logout}>
      <button className="w-full rounded-lg px-3 py-2 text-left text-sm text-slate-500 hover:bg-slate-50">Se déconnecter</button>
    </form>
  );
  return (
    <div className="flex">
      <Sidebar logout={logoutButton} />
      <main className="min-w-0 flex-1 px-4 pb-24 pt-5 sm:px-6 md:pb-10 lg:px-8">
        <div className="mx-auto max-w-[1400px]">{children}</div>
      </main>
      <BottomNav />
    </div>
  );
}
