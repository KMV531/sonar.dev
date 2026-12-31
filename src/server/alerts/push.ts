import "server-only";

import { sendNotification, WebPushError } from "web-push";

import type { AppEnv } from "@/env";

import type { PushMessage } from "./rules";

// L'envoi d'un push à un appareil, par web-push : le message est chiffré pour l'appareil
// et signé avec tes clés VAPID. Le service de push (Google, Apple…) le garde 24 h si
// l'appareil est éteint.

export type Vapid = { subject: string; publicKey: string; privateKey: string };

export type Device = { endpoint: string; p256dh: string; auth: string };

export type Delivery = { status: "sent" } | { status: "gone" } | { status: "failed"; error: string };

export type Send = typeof sendNotification;

const DAY_S = 24 * 60 * 60;

/**
 * Le « sujet » VAPID dit aux services de push qui envoie : l'adresse de sonar. Jamais ton
 * e-mail. Apple refuse une adresse en http, d'où le https:// même en local.
 */
export function vapidFrom(env: Pick<AppEnv, "BETTER_AUTH_URL" | "VAPID_PUBLIC_KEY" | "VAPID_PRIVATE_KEY">): Vapid {
  return {
    subject: `https://${new URL(env.BETTER_AUTH_URL).host}`,
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
  };
}

/**
 * Un 404 ou un 410 : l'appareil s'est désabonné, ou le navigateur a changé d'adresse. Le
 * reste (réseau, service en panne) est une erreur passagère : on réessaiera.
 */
export async function deliver(
  device: Device,
  message: PushMessage,
  vapid: Vapid,
  { ttl = DAY_S, send = sendNotification }: { ttl?: number; send?: Send } = {},
): Promise<Delivery> {
  const { title, body, url, tag } = message;
  try {
    await send({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }, JSON.stringify({ title, body, url, tag }), {
      vapidDetails: vapid,
      TTL: ttl,
      urgency: message.urgent ? "high" : "normal",
      // Un message pas encore livré avec le même sujet est remplacé (32 caractères au plus).
      ...(/^[\w-]{1,32}$/.test(tag) ? { topic: tag } : {}),
      timeout: 10_000,
    });
    return { status: "sent" };
  } catch (error) {
    if (error instanceof WebPushError) {
      if (error.statusCode === 404 || error.statusCode === 410) return { status: "gone" };
      return { status: "failed", error: `${error.statusCode} ${String(error.body ?? "").slice(0, 160)}`.trim() };
    }
    return { status: "failed", error: error instanceof Error ? error.message : String(error) };
  }
}
