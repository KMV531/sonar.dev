import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/server/auth";

// La couche d'accès aux sessions. Toute page, route ou server action qui touche à tes
// données passe par ici : proxy.ts ne regarde que la présence du cookie.

export type CurrentUser = { id: string; email: string; name: string };

// Lecture seule : un Server Component ne peut pas réécrire le cookie. C'est
// <SessionRefresh /> qui prolonge la session, par une vraie requête HTTP.
async function readSession() {
  return auth.api.getSession({
    headers: await headers(),
    query: { disableRefresh: true },
  });
}

/**
 * Pour les pages. Renvoie vers /connexion sans session valide.
 * À appeler derrière un <Suspense> : la session se lit au moment de la requête.
 */
export async function getCurrentUser(): Promise<CurrentUser> {
  "use cache: private";
  const session = await readSession();
  if (!session) redirect("/connexion");
  const { id, email, name } = session.user;
  return { id, email, name };
}

/**
 * Pour les server actions et les routes : relit la session à chaque appel, sans cache.
 * Renvoie null sans session valide ; à l'appelant de répondre 401 ou de rediriger.
 */
export async function verifySession(): Promise<CurrentUser | null> {
  const session = await readSession();
  if (!session) return null;
  const { id, email, name } = session.user;
  return { id, email, name };
}
