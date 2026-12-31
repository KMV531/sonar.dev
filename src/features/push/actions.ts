"use server";

import { getAppEnv } from "@/env";
import { deliver, vapidFrom } from "@/server/alerts/push";
import { testMessage } from "@/server/alerts/rules";
import { subscriptionInput } from "@/server/alerts/subscription";
import { getDb } from "@/server/db";
import { verifySession } from "@/server/session";

// Les server actions des notifications (Réglages) : abonner cet appareil, le désabonner,
// lui envoyer un test. Chacune revérifie la session, et ne touche qu'aux appareils du compte.

export type PushResult = { tone: "ok" | "error"; message: string };

const SESSION_EXPIRED: PushResult = { tone: "error", message: "Ta session a expiré : reconnecte-toi." };

/** Appelée à l'activation, puis à chaque ouverture de Réglages : l'adresse peut changer. */
export async function savePushSubscriptionAction(input: unknown): Promise<PushResult> {
  const user = await verifySession();
  if (!user) return SESSION_EXPIRED;
  const parsed = subscriptionInput.safeParse(input);
  if (!parsed.success) {
    return { tone: "error", message: "Ce navigateur a donné un abonnement que sonar ne reconnaît pas." };
  }
  const { endpoint, keys, timeZone } = parsed.data;
  const db = getDb();
  await db.$transaction([
    db.pushSubscription.upsert({
      where: { endpoint },
      create: { userId: user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth },
      update: { userId: user.id, p256dh: keys.p256dh, auth: keys.auth },
    }),
    ...(timeZone ? [db.user.update({ where: { id: user.id }, data: { timeZone } })] : []),
  ]);
  return { tone: "ok", message: "Notifications activées sur cet appareil." };
}

export async function deletePushSubscriptionAction(endpoint: string): Promise<PushResult> {
  const user = await verifySession();
  if (!user) return SESSION_EXPIRED;
  await getDb().pushSubscription.deleteMany({ where: { userId: user.id, endpoint: String(endpoint) } });
  return { tone: "ok", message: "Notifications coupées sur cet appareil." };
}

export async function sendTestPushAction(endpoint: string): Promise<PushResult> {
  const user = await verifySession();
  if (!user) return SESSION_EXPIRED;
  const db = getDb();
  const device = await db.pushSubscription.findFirst({
    where: { userId: user.id, endpoint: String(endpoint) },
    select: { id: true, endpoint: true, p256dh: true, auth: true },
  });
  if (!device) return { tone: "error", message: "Cet appareil n\u2019est plus abonné : réactive les notifications." };
  // Gardé 5 minutes seulement : un test qui arrive une heure plus tard ne prouve rien.
  const result = await deliver(device, testMessage(new Date()), vapidFrom(getAppEnv()), { ttl: 300 });
  if (result.status === "sent") return { tone: "ok", message: "Test envoyé : la notification arrive dans quelques secondes." };
  if (result.status === "gone") {
    await db.pushSubscription.deleteMany({ where: { id: device.id } });
    return { tone: "error", message: "Le service de push ne connaît plus cet appareil : réactive les notifications." };
  }
  return { tone: "error", message: `Le test n\u2019est pas parti (${result.error}). Réessaie dans un moment.` };
}
