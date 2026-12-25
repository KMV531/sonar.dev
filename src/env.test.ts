import { describe, expect, test } from "vitest";

import { parseAppEnv, parseEnv, parseTaskEnv } from "./env";

const shared = {
  DATABASE_URL: "postgresql://user:secret@ep-test-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require",
};

const app = {
  ...shared,
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
  ALLOWED_EMAIL: "moi@exemple.fr",
  RESEND_API_KEY: "re_test",
  EMAIL_FROM: "sonar <onboarding@resend.dev>",
};

function errorOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    return (error as Error).message;
  }
  return "";
}

describe("parseEnv (app et tâches de fond)", () => {
  test("accepte une URL Neon", () => {
    expect(parseEnv(shared).DATABASE_URL).toBe(shared.DATABASE_URL);
  });

  test("refuse de démarrer sans DATABASE_URL, et dit laquelle manque", () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL : manquante/);
  });

  test("refuse une URL qui n'est pas du Postgres", () => {
    expect(() => parseEnv({ DATABASE_URL: "https://neon.tech" })).toThrow(/DATABASE_URL : doit être/);
  });

  test("le message d'erreur ne recopie jamais la valeur", () => {
    const message = errorOf(() => parseEnv({ DATABASE_URL: "mysql://user:secret@host/db" }));
    expect(message).toContain("DATABASE_URL");
    expect(message).not.toContain("secret");
  });
});

describe("parseAppEnv (l'app sur Vercel)", () => {
  test("accepte une configuration complète", () => {
    expect(parseAppEnv(app).ALLOWED_EMAIL).toBe("moi@exemple.fr");
  });

  test("ALLOWED_EMAIL est obligatoire : vide ou absente, l'app ne démarre pas", () => {
    expect(() => parseAppEnv({ ...app, ALLOWED_EMAIL: undefined })).toThrow(/ALLOWED_EMAIL : manquante/);
    expect(() => parseAppEnv({ ...app, ALLOWED_EMAIL: "" })).toThrow(/ALLOWED_EMAIL : doit être/);
    expect(() => parseAppEnv({ ...app, ALLOWED_EMAIL: "   " })).toThrow(/ALLOWED_EMAIL/);
  });

  test("ALLOWED_EMAIL est comparée en minuscules, sans espaces", () => {
    expect(parseAppEnv({ ...app, ALLOWED_EMAIL: "  Moi@Exemple.FR " }).ALLOWED_EMAIL).toBe("moi@exemple.fr");
  });

  test("refuse un secret trop court", () => {
    expect(() => parseAppEnv({ ...app, BETTER_AUTH_SECRET: "court" })).toThrow(/BETTER_AUTH_SECRET : doit faire/);
  });

  test("liste toutes les variables qui manquent d'un coup", () => {
    const message = errorOf(() => parseAppEnv(shared));
    for (const name of ["BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "ALLOWED_EMAIL", "RESEND_API_KEY", "EMAIL_FROM"]) {
      expect(message).toContain(`${name} : manquante`);
    }
  });
});

describe("parseTaskEnv (les tâches de fond sur Trigger.dev)", () => {
  test("accepte un jeton GitHub fine-grained ou classique", () => {
    expect(parseTaskEnv({ ...shared, GITHUB_TOKEN: `github_pat_${"a".repeat(40)}` }).GITHUB_TOKEN).toMatch(/^github_pat_/);
    expect(parseTaskEnv({ ...shared, GITHUB_TOKEN: `ghp_${"a".repeat(36)}` }).GITHUB_TOKEN).toMatch(/^ghp_/);
  });

  test("refuse un jeton absent ou qui n'en est pas un", () => {
    expect(() => parseTaskEnv(shared)).toThrow(/GITHUB_TOKEN : manquante/);
    expect(() => parseTaskEnv({ ...shared, GITHUB_TOKEN: "pas-un-jeton" })).toThrow(/GITHUB_TOKEN : doit être/);
  });

  test("ne demande pas les variables de l'app", () => {
    expect(() => parseTaskEnv({ ...shared, GITHUB_TOKEN: `github_pat_${"a".repeat(40)}` })).not.toThrow();
  });
});
