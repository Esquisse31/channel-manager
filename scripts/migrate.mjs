// Met la base de données à jour au démarrage.
// - Base locale (fichier) : "prisma migrate deploy".
// - Turso (libsql://…) : applique nous-mêmes les fichiers prisma/migrations/*/migration.sql,
//   car Prisma ne sait pas migrer une base Turso distante.
import "dotenv/config";
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";

const url = process.env.DATABASE_URL ?? "file:./data/app.db";
const turso = /^(libsql|https?|wss?):\/\//i.test(url) || process.env.DB_DRIVER === "libsql";

if (!turso) {
  mkdirSync("data", { recursive: true });
  execSync("npx prisma migrate deploy", { stdio: "inherit" });
  process.exit(0);
}

const { createClient } = await import("@libsql/client");
const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN || undefined });

await client.execute(
  `CREATE TABLE IF NOT EXISTS "_cm_migrations" ("name" TEXT PRIMARY KEY, "appliedAt" TEXT NOT NULL)`,
);
const done = new Set((await client.execute(`SELECT name FROM "_cm_migrations"`)).rows.map((r) => r.name));
const dir = "prisma/migrations";
const names = readdirSync(dir).filter((n) => existsSync(path.join(dir, n, "migration.sql"))).sort();

let applied = 0;
for (const name of names) {
  if (done.has(name)) continue;
  const sql = readFileSync(path.join(dir, name, "migration.sql"), "utf8");
  console.log(`[migration] ${name}`);
  await client.executeMultiple(`PRAGMA foreign_keys=OFF;\n${sql}\nPRAGMA foreign_keys=ON;`);
  await client.execute({ sql: `INSERT INTO "_cm_migrations" (name, appliedAt) VALUES (?, ?)`, args: [name, new Date().toISOString()] });
  applied++;
}
console.log(applied ? `[migration] ${applied} migration(s) appliquée(s) sur Turso.` : "[migration] Base Turso à jour.");
client.close();
