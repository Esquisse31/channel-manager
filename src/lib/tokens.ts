import { randomBytes } from "node:crypto";

/** Jeton secret de 32 caractères pour les URL iCal d'export. */
export const newToken = () => randomBytes(24).toString("base64url");

export function publicUrl(): string {
  return (process.env.PUBLIC_URL || "http://localhost:3000").replace(/\/+$/, "");
}

export const exportUrl = (token: string) => `${publicUrl()}/ical/${token}.ics`;
