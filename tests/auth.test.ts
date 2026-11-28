import { beforeAll, describe, expect, it } from "vitest";
import { checkPassword, createSessionValue, verifySessionValue } from "@/lib/auth";

beforeAll(() => {
  process.env.SESSION_SECRET = "secret-de-test-suffisamment-long";
  process.env.APP_PASSWORD = "mon mot de passe";
});

describe("session et mot de passe", () => {
  it("fonctionne sans SESSION_SECRET (clé dérivée du mot de passe)", async () => {
    const saved = process.env.SESSION_SECRET;
    delete process.env.SESSION_SECRET;
    const v = await createSessionValue(1_000);
    expect(await verifySessionValue(v, 2_000)).toBe(true);
    process.env.APP_PASSWORD = "autre mot de passe";
    expect(await verifySessionValue(v, 2_000)).toBe(false); // changer le mot de passe invalide les sessions
    process.env.APP_PASSWORD = "mon mot de passe";
    process.env.SESSION_SECRET = saved;
  });
  it("accepte une session valide et refuse une session falsifiée ou expirée", async () => {
    const v = await createSessionValue(1_000);
    expect(await verifySessionValue(v, 2_000)).toBe(true);
    expect(await verifySessionValue(v.replace(/.$/, (c) => (c === "A" ? "B" : "A")), 2_000)).toBe(false);
    expect(await verifySessionValue(`99999999999999.${v.split(".")[1]}`, 2_000)).toBe(false);
    expect(await verifySessionValue(v, 1_000 + 31 * 86400_000)).toBe(false);
    expect(await verifySessionValue(undefined)).toBe(false);
  });
  it("vérifie le mot de passe", async () => {
    expect(await checkPassword("mon mot de passe")).toBe(true);
    expect(await checkPassword("Mon mot de passe")).toBe(false);
    expect(await checkPassword("")).toBe(false);
  });
});
