// Session : cookie signé (HMAC-SHA256) contenant une date d'expiration. Fonctionne partout (Web Crypto).
export const SESSION_COOKIE = "cm_session";
export const SESSION_DAYS = 30;

const enc = new TextEncoder();

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET manquant ou trop court dans le fichier .env");
  return s;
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
