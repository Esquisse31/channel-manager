// Exécuté une fois au démarrage du serveur : données initiales + synchronisation automatique.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const g = globalThis as unknown as { __cmScheduler?: boolean };
  if (g.__cmScheduler) return;
  g.__cmScheduler = true;

  const { ensureInitialData } = await import("./lib/bootstrap");
  const { syncAll } = await import("./lib/sync");
  try {
    await ensureInitialData();
  } catch (e) {
    console.error("[démarrage] Impossible d'initialiser la base :", e);
  }

  const minutes = Math.min(120, Math.max(5, Number(process.env.SYNC_INTERVAL_MINUTES) || 20));
  const run = async () => {
    try {
      const res = await syncAll();
      const errors = res.filter((r) => !r.ok).length;
      if (res.length) console.log(`[synchro] ${res.length} calendrier(s), ${errors} erreur(s)`);
    } catch (e) {
      console.error("[synchro] Échec :", e);
    }
  };
  setTimeout(run, 10_000);
  setInterval(run, minutes * 60_000);
  console.log(`[synchro] Automatique toutes les ${minutes} minutes`);
}
