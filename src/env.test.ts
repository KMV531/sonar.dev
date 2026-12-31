import { describe, expect, test } from "vitest";

import { parseAppEnv, parseEnv } from "./env";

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
  GITHUB_TOKEN: `github_pat_${"a".repeat(40)}`,
  GROQ_API_KEY: "gsk_test",
  VAPID_PUBLIC_KEY: `B${"a".repeat(86)}`,
  VAPID_PRIVATE_KEY: "b".repeat(43),
};

function errorOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    return (error as Error).message;
  }
  return "";
}

describe("parseEnv (la base seule)", () => {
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
    for (const name of [
      "BETTER_AUTH_SECRET",
      "BETTER_AUTH_URL",
      "ALLOWED_EMAIL",
      "RESEND_API_KEY",
      "EMAIL_FROM",
      "GITHUB_TOKEN",
      "GROQ_API_KEY",
      "VAPID_PUBLIC_KEY",
      "VAPID_PRIVATE_KEY",
    ]) {
      expect(message).toContain(`${name} : manquante`);
    }
  });

  test("accepte un jeton GitHub fine-grained ou classique", () => {
    expect(parseAppEnv(app).GITHUB_TOKEN).toMatch(/^github_pat_/);
    expect(parseAppEnv({ ...app, GITHUB_TOKEN: `ghp_${"a".repeat(36)}` }).GITHUB_TOKEN).toMatch(/^ghp_/);
  });

  test("refuse une clé Groq qui n'en est pas une", () => {
    expect(() => parseAppEnv({ ...app, GROQ_API_KEY: "sk-openai" })).toThrow(/GROQ_API_KEY : doit commencer par gsk_/);
  });

  test("refuse des clés VAPID inversées ou tronquées, sans recopier leur valeur", () => {
    const swapped = errorOf(() =>
      parseAppEnv({ ...app, VAPID_PUBLIC_KEY: app.VAPID_PRIVATE_KEY, VAPID_PRIVATE_KEY: app.VAPID_PUBLIC_KEY }),
    );
    expect(swapped).toMatch(/VAPID_PUBLIC_KEY : doit être/);
    expect(swapped).toMatch(/VAPID_PRIVATE_KEY : doit être/);
    expect(swapped).not.toContain(app.VAPID_PRIVATE_KEY);
    expect(() => parseAppEnv({ ...app, VAPID_PUBLIC_KEY: app.VAPID_PUBLIC_KEY.slice(0, 60) })).toThrow(/VAPID_PUBLIC_KEY/);
  });

  test("accepte des clés VAPID collées avec un espace en trop", () => {
    expect(parseAppEnv({ ...app, VAPID_PRIVATE_KEY: ` ${app.VAPID_PRIVATE_KEY}\n` }).VAPID_PRIVATE_KEY).toBe(app.VAPID_PRIVATE_KEY);
  });

  test("refuse un jeton GitHub absent ou qui n'en est pas un", () => {
    expect(() => parseAppEnv({ ...app, GITHUB_TOKEN: undefined })).toThrow(/GITHUB_TOKEN : manquante/);
    expect(() => parseAppEnv({ ...app, GITHUB_TOKEN: "pas-un-jeton" })).toThrow(/GITHUB_TOKEN : doit être/);
  });
});
