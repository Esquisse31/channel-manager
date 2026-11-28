// Prépare l'application au premier lancement : crée le fichier .env et le dossier data/.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";

mkdirSync("data", { recursive: true });

if (existsSync(".env")) {
  console.log("✓ Le fichier .env existe déjà, je n'y touche pas.");
} else {
  // Le mot de passe peut être donné directement : npm run setup -- "mon mot de passe"
  let password = process.argv.slice(2).join(" ").trim();
  if (!password && process.stdin.isTTY) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    password = (await rl.question("Choisissez le mot de passe de l'application, puis appuyez sur Entrée : ")).trim();
    rl.close();
  }
  if (!password) {
    password = randomBytes(6).toString("base64url");
    console.log(`Mot de passe généré automatiquement : ${password}`);
  }
  const env = readFileSync(".env.example", "utf8")
    .replace(/APP_PASSWORD=".*"/, `APP_PASSWORD="${password.replace(/"/g, '\\"')}"`)
    .replace(/SESSION_SECRET=".*"/, `SESSION_SECRET="${randomBytes(32).toString("hex")}"`);
  writeFileSync(".env", env);
  console.log("✓ Fichier .env créé (vous pouvez le modifier plus tard).");
}
