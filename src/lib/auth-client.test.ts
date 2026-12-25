import { afterEach, describe, expect, test, vi } from "vitest";

import { authClient, fetchOrNetworkError } from "./auth-client";

describe("fetchOrNetworkError", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("une coupure réseau devient une réponse 503 avec le code NETWORK_ERROR", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const response = await fetchOrNetworkError("/api/auth/sign-in/email");
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "NETWORK_ERROR" });
  });

  test("une vraie réponse passe telle quelle, même en erreur", async () => {
    const real = new Response("{}", { status: 401 });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(real));
    expect(await fetchOrNetworkError("/api/auth/sign-in/email")).toBe(real);
  });

  test("le client Better Auth renvoie alors { error } au lieu de lever une erreur", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const { data, error } = await authClient.signIn.email({ email: "moi@exemple.fr", password: "x".repeat(10) });
    expect(data).toBeNull();
    expect(error).toMatchObject({ code: "NETWORK_ERROR", status: 503 });
  });
});
