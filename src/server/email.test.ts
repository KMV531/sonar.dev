import { describe, expect, test, vi } from "vitest";

// email.ts commence par import "server-only", qui refuse de se charger hors de Next.
vi.mock("server-only", () => ({}));

const { codeEmail } = await import("./email");

describe("codeEmail", () => {
  test("met le code dans l'objet, le texte et le HTML", () => {
    const email = codeEmail("email-verification", "482913", 10);
    expect(email.subject).toBe("482913 est ton code sonar");
    expect(email.text).toContain("482913");
    expect(email.html).toContain("482913");
  });

  test("dit à quoi sert le code et quand il expire", () => {
    const email = codeEmail("forget-password", "000111", 10);
    expect(email.text).toMatch(/nouveau mot de passe/);
    expect(email.text).toMatch(/expire dans 10 minutes/);
  });

  test("ne contient aucun lien : le code se tape dans sonar", () => {
    const email = codeEmail("email-verification", "123456", 10);
    expect(email.html).not.toMatch(/href=/);
    expect(email.text).not.toMatch(/https?:\/\//);
  });
});
