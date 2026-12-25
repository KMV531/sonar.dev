import { describe, expect, test } from "vitest";

import { parseEnv } from "./env";

const valid = {
  DATABASE_URL: "postgresql://user:secret@ep-test-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require",
};

describe("parseEnv", () => {
  test("accepte une URL Neon", () => {
    expect(parseEnv(valid).DATABASE_URL).toBe(valid.DATABASE_URL);
  });

  test("refuse de démarrer sans DATABASE_URL, et dit laquelle manque", () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL : manquante/);
  });

  test("refuse une URL qui n'est pas du Postgres", () => {
    expect(() => parseEnv({ DATABASE_URL: "https://neon.tech" })).toThrow(/DATABASE_URL : doit être/);
  });

  test("le message d'erreur ne recopie jamais la valeur", () => {
    let message = "";
    try {
      parseEnv({ DATABASE_URL: "mysql://user:secret@host/db" });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain("DATABASE_URL");
    expect(message).not.toContain("secret");
  });
});
