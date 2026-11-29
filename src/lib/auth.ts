// Session : cookie signé (HMAC-SHA256) contenant une date d'expiration. Fonctionne partout (Web Crypto).
export const SESSION_COOKIE = "cm_session";
export const SESSION_DAYS = 30;

const enc = new TextEncoder();

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  // Sans SESSION_SECRET : clé dérivée du mot de passe (et du jeton Turso s'il existe).
  // Changer le mot de passe déconnecte donc toutes les sessions, ce qui est voulu.
  const pw = process.env.APP_PASSWORD;
  if (!pw) throw new Error("APP_PASSWORD manquant : définissez un mot de passe (fichier .env ou variables de l'hébergeur).");
  return `cm-session-v1|${pw}|${process.env.TURSO_AUTH_TOKEN ?? ""}|${process.env.DATABASE_URL ?? ""}`;
}

async function hmac(data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
  return Buffer.from(sig).toString("base64url");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function createSessionValue(now = Date.now()): Promise<string> {
  const exp = String(now + SESSION_DAYS * 86400_000);
  return `${exp}.${await hmac(exp)}`;
}

export async function verifySessionValue(value: string | undefined, now = Date.now()): Promise<boolean> {
  if (!value) return false;
  const [exp, sig] = value.split(".");
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < now) return false;
  try {
    return safeEqual(sig, await hmac(exp));
  } catch {
    return false; // configuration incomplète : on renvoie vers la page de connexion
  }
}

export async function checkPassword(input: string): Promise<boolean> {
  const expected = process.env.APP_PASSWORD;
  if (!expected) return false;
  // On compare les empreintes pour un temps constant quelle que soit la longueur.
  return safeEqual(await hmac(`pw:${input}`), await hmac(`pw:${expected}`));
}

/** Clé secrète que le script Gmail joint à chaque envoi (dérivée de la configuration, rien à saisir). */
export async function inboundEmailKey(): Promise<string> {
  return (await hmac("inbound-email-v1")).slice(0, 32);
}

export async function checkInboundEmailKey(key: string | null | undefined): Promise<boolean> {
  if (!key) return false;
  return safeEqual(key, await inboundEmailKey());
}
