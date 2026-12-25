import { emailOTPClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/**
 * fetch, mais une coupure réseau renvoie une réponse 503 au lieu de lever une erreur.
 * Sans ça, l'appel planterait et les formulaires n'afficheraient aucun message ; avec,
 * l'erreur arrive comme les autres, dans { error }, avec le code NETWORK_ERROR.
 */
export async function fetchOrNetworkError(
  input: string | URL | Request,
  init?: RequestInit,
): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    return Response.json(
      { code: "NETWORK_ERROR", message: "Network error" },
      { status: 503, statusText: "Network Error" },
    );
  }
}

// Better Auth côté navigateur. Les formulaires passent par lui, donc par /api/auth :
// c'est là que Better Auth compte les tentatives (pas dans les appels directs côté serveur).
export const authClient = createAuthClient({
  plugins: [emailOTPClient()],
  fetchOptions: { customFetchImpl: fetchOrNetworkError },
});
