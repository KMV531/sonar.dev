import { z } from "zod";

import { isValidTimeZone } from "./rules";

// L'abonnement d'un appareil, tel que le navigateur le donne (PushSubscription.toJSON()),
// vérifié avant d'être gardé : le serveur enverra des requêtes à cette adresse.

/**
 * Les services de push des navigateurs : Google (Chrome, Android, Opera, Samsung), Mozilla
 * (Firefox), Apple (Safari, iPhone), Microsoft (Edge sur Windows). Une autre adresse est
 * refusée : sonar n'envoie rien ailleurs.
 */
const PUSH_HOSTS = ["fcm.googleapis.com", "android.googleapis.com"];
const PUSH_HOST_SUFFIXES = ["push.services.mozilla.com", "push.apple.com", "notify.windows.com"];

export function isPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  return PUSH_HOSTS.includes(host) || PUSH_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

const base64url = z.string().regex(/^[\w-]+={0,2}$/);

export const subscriptionInput = z.object({
  endpoint: z.string().max(1000).refine(isPushEndpoint),
  keys: z.object({
    // La clé publique de l'appareil (P-256, 65 octets) et son secret (16 octets).
    p256dh: base64url.min(80).max(100),
    auth: base64url.min(16).max(30),
  }),
  // Le fuseau du navigateur, pour les heures calmes.
  timeZone: z.string().max(64).refine(isValidTimeZone).optional(),
});

export type SubscriptionInput = z.infer<typeof subscriptionInput>;
