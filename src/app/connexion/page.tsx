import { LoginForm } from "./form";

export const metadata = { title: "Connexion — Channel Manager" };

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="card w-full max-w-sm p-6">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-xl text-white">⌂</div>
          <h1 className="text-lg font-semibold">Channel Manager</h1>
          <p className="text-sm text-slate-500">Airbnb · Booking · réservations directes</p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
