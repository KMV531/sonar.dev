import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";

import { deliver, type Send, type Vapid } from "./push";
import { ALERT_WINDOW_HOURS, notificationsFor, planAlerts } from "./rules";

// send-alerts (étape 4.2), après chaque tri : pour chaque compte qui a un appareil abonné,
// les failles et versions majeures des dernières 24 h qui touchent ses sujets et n'ont pas
// encore eu d'alerte. Une alerte n'est notée qu'une fois livrée à au moins un appareil :
// sinon elle repart au passage suivant.

const HOUR_MS = 60 * 60 * 1000;

export type AlertsSummary = {
  devices: number;
  /** Histoires de la fenêtre qui touchent tes sujets, sans alerte encore. */
  candidates: number;
  alerts: number;
  notifications: number;
  waiting: number;
  repeats: number;
  /** Appareils désabonnés, retirés de la base. */
  gone: number;
  failed: number;
  errors: string[];
};

export async function sendAlerts(
  db: PrismaClient,
  { now, vapid, send }: { now: Date; vapid: Vapid; send?: Send },
): Promise<AlertsSummary> {
  const summary: AlertsSummary = { devices: 0, candidates: 0, alerts: 0, notifications: 0, waiting: 0, repeats: 0, gone: 0, failed: 0, errors: [] };
  const users = await db.user.findMany({
    where: { pushSubscriptions: { some: {} } },
    select: {
      id: true,
      alertVulnerability: true,
      alertMajorRelease: true,
      quietHours: true,
      criticalAtNight: true,
      timeZone: true,
      pushSubscriptions: { select: { id: true, endpoint: true, p256dh: true, auth: true } },
    },
  });

  for (const { pushSubscriptions: devices, ...user } of users) {
    summary.devices += devices.length;
    const mine = { topic: { userId: user.id } };
    const [stories, recent] = await Promise.all([
      db.story.findMany({
        where: {
          firstSeenAt: { gte: new Date(now.getTime() - ALERT_WINDOW_HOURS * HOUR_MS) },
          type: { in: ["VULNERABILITY", "MAJOR_RELEASE"] },
          topics: { some: mine },
          alerts: { none: { userId: user.id } },
        },
        select: {
          id: true,
          title: true,
          type: true,
          firstSeenAt: true,
          card: true,
          topics: { where: mine, select: { topic: { select: { id: true, name: true } } } },
          items: { select: { excerpt: true, source: { select: { kind: true } } } },
        },
      }),
      // Deux fenêtres : une version annoncée hier par son dépôt ne revient pas par son blog.
      db.alert.findMany({
        where: { userId: user.id, type: "MAJOR_RELEASE", sentAt: { gte: new Date(now.getTime() - 2 * ALERT_WINDOW_HOURS * HOUR_MS) } },
        select: { type: true, story: { select: { topics: { where: mine, select: { topicId: true } } } } },
      }),
    ]);
    summary.candidates += stories.length;

    const plan = planAlerts(
      stories.map((story) => ({
        ...story,
        topics: story.topics.map((link) => link.topic),
        items: story.items.map((item) => ({ excerpt: item.excerpt, sourceKind: item.source.kind })),
      })),
      user,
      now,
      recent.map((alert) => ({ type: alert.type, topicIds: alert.story.topics.map((link) => link.topicId) })),
    );
    summary.waiting += plan.waiting;
    summary.repeats += plan.repeats;
    if (plan.send.length === 0) continue;

    let delivered = false;
    for (const device of devices) {
      for (const message of notificationsFor(plan.send)) {
        const result = await deliver(device, message, vapid, { send });
        if (result.status === "sent") {
          delivered = true;
          summary.notifications += 1;
          continue;
        }
        if (result.status === "gone") {
          await db.pushSubscription.deleteMany({ where: { id: device.id } });
          summary.gone += 1;
          break;
        }
        summary.failed += 1;
        summary.errors.push(result.error);
      }
    }
    if (!delivered) continue;
    const { count } = await db.alert.createMany({
      data: plan.send.map((alert) => ({ userId: user.id, storyId: alert.storyId, type: alert.type, sentAt: now })),
      skipDuplicates: true,
    });
    summary.alerts += count;
  }
  return summary;
}
