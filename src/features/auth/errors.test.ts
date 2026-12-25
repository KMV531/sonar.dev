import { describe, expect, test } from "vitest";

import { authErrorMessage } from "./errors";

describe("authErrorMessage", () => {
  test("traduit un code connu", () => {
    expect(authErrorMessage({ code: "INVALID_OTP", status: 400 })).toBe("Ce code n'est pas le bon.");
  });

  test("un 429 parle des tentatives, quel que soit le code", () => {
    expect(authErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD", status: 429 })).toMatch(/Trop de tentatives/);
  });

  test("une coupure réseau a son propre message", () => {
    expect(authErrorMessage({ code: "NETWORK_ERROR", status: 503 })).toMatch(/Impossible de joindre sonar/);
  });

  test("un code inconnu donne un message générique, jamais le message anglais", () => {
    expect(authErrorMessage({ code: "SOMETHING_NEW", message: "Something went wrong" })).toBe(
      "Ça n'a pas marché. Réessaie dans un instant.",
    );
    expect(authErrorMessage(null)).toBe("Ça n'a pas marché. Réessaie dans un instant.");
  });
});
