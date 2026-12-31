import "server-only";

import type { Prisma, PrismaClient } from "@/generated/prisma/client";

import { addDays, daysToCount, purgeCutoffs } from "./rules";

// La tâche de nuit (diagramme 5) : les compteurs des jours passés dans DailyStat, puis la
// purge de ce qui a expiré. Les compteurs d'abord : un article purgé ne se compte plus.

export type DayCounts = { collected: number; stories: number; inBrief: number; alerts: number };

/**
 * Un jour UTC : les articles collectés, les histoires nées ce jour-là (leur premier article
 * est arrivé ce jour-là), celles qui sont entrées dans un brief, et les alertes envoyées.
 */
export async function countDay(db: PrismaClient, day: Date): Promise<DayCounts> {
  const range = { gte: day, lt: addDays(day, 1) };
  const born = { items: { some: { createdAt: range }, none: { createdAt: { lt: day } } } };
  const [collected, stories, inBrief, alerts] = await Promise.all([
    db.item.count({ where: { createdAt: range } }),
    db.story.count({ where: born }),
    db.story.count({ where: { ...born, stage: "IN_BRIEF" } }),
    db.alert.count({ where: { sentAt: range } }),
  ]);
  return { collected, stories, inBrief, alerts };
}

export async function writeDailyStats(db: PrismaClient, now: Date): Promise<{ days: string[]; yesterday: DayCounts | null }> {
  const [last, first] = await Promise.all([
    db.dailyStat.findFirst({ orderBy: { date: "desc" }, select: { date: true } }),
    db.item.aggregate({ _min: { createdAt: true } }),
  ]);
  const days = daysToCount({ now, firstData: first._min.createdAt, lastCounted: last?.date ?? null });
  let yesterday: DayCounts | null = null;
  for (const day of days) {
    const counts = await countDay(db, day);
    await db.dailyStat.upsert({ where: { date: day }, create: { date: day, ...counts }, update: counts });
    yesterday = counts;
  }
  return { days: days.map((day) => day.toISOString().slice(0, 10)), yesterday };
}

export type PurgeSummary = { alerts: number; feedback: number; stories: number; items: number };

/**
 * Ce qui a expiré, table par table. Une histoire de ton carnet et ses articles ne partent
 * jamais. Partagé par purge() et par les vérifications en lecture seule (count).
 */
export function purgeFilters(now: Date) {
  const cutoff = purgeCutoffs(now);
  const notKept = { userStories: { none: { status: "KEPT" as const } } };
  return {
    alerts: { sentAt: { lt: cutoff.alerts } },
    feedback: { status: { not: "KEPT" as const }, updatedAt: { lt: cutoff.feedback } },
    stories: { firstSeenAt: { lt: cutoff.stories }, ...notKept },
    items: { createdAt: { lt: cutoff.items }, OR: [{ storyId: null }, { story: notKept }] },
  } satisfies {
    alerts: Prisma.AlertWhereInput;
    feedback: Prisma.UserStoryWhereInput;
    stories: Prisma.StoryWhereInput;
    items: Prisma.ItemWhereInput;
  };
}

/**
 * Dans l'ordre des liens : alertes et retours, puis histoires (leurs liens partent avec
 * elles, leurs articles restent sans histoire), puis articles.
 */
export async function purge(db: PrismaClient, now: Date): Promise<PurgeSummary> {
  const where = purgeFilters(now);
  const alerts = await db.alert.deleteMany({ where: where.alerts });
  const feedback = await db.userStory.deleteMany({ where: where.feedback });
  const stories = await db.story.deleteMany({ where: where.stories });
  const items = await db.item.deleteMany({ where: where.items });
  return { alerts: alerts.count, feedback: feedback.count, stories: stories.count, items: items.count };
}
