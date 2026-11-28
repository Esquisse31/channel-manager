import { PrismaClient } from "@/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaLibSql } from "@prisma/adapter-libsql";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * Deux modes :
 * - fichier local (file:./data/app.db) : sur votre ordinateur ou un serveur avec disque ;
 * - Turso (libsql://…) : base en ligne gratuite, pour un hébergement sans disque (Render gratuit).
 */
export function isTurso(url = process.env.DATABASE_URL ?? "") {
  return /^(libsql|https?|wss?):\/\//i.test(url) || process.env.DB_DRIVER === "libsql";
}

function create() {
  const url = process.env.DATABASE_URL ?? "file:./data/app.db";
  const adapter = isTurso(url)
    ? new PrismaLibSql({ url, authToken: process.env.TURSO_AUTH_TOKEN || undefined })
    : new PrismaBetterSqlite3({ url });
  return new PrismaClient({ adapter });
}

export const db = globalForPrisma.prisma ?? create();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
