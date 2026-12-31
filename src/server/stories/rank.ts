import "server-only";

import { randomUUID } from "node:crypto";

import type { PrismaClient } from "@/generated/prisma/client";
import { CLUSTER_WINDOW_HOURS, clusterItems } from "@/server/ranking/cluster";
import { noiseReason } from "@/server/ranking/noise";
import { rankStory } from "@/server/ranking/story";
import { compileTopic, type CompiledTopic, matchTopics } from "@/server/ranking/topics";
import { loadTopicRules } from "@/server/topics/topics";

// Un passage de tri (diagramme 5, rank-items) : les nouveaux articles rejoignent leur
// histoire, puis chaque histoire de la semaine est recalculée (maturation, radar, score).
// Les calculs sont dans server/ranking/ ; ici, seulement les lectures et les écritures.

/** Les histoires recalculées à chaque passage : la semaine, comme la vue « Cette semaine ». */
export const ACTIVE_DAYS = 7;
const HOUR_MS = 60 * 60 * 1000;

export type RankSummary = {
  /** Articles pas encore rangés au début du passage. */
  pending: number;
  /** Écartés par le filtre de base (supprimés : la collecte ne les reprendra pas). */
  noise: number;
  /** Histoires ouvertes par ce passage. */
  created: number;
  /** Histoires de la semaine recalculées, et celles qui viennent de finir de mûrir. */
  rescored: number;
  matured: number;
  /** Liens avec tes sujets ajoutés et retirés (une histoire peut toucher un sujet de plus). */
  topicLinks: { added: number; removed: number; updated: number };
};

async function clusterPending(db: PrismaClient): Promise<Pick<RankSummary, "pending" | "noise" | "created">> {
  const pending = await db.item.findMany({
    where: { storyId: null },
    select: { id: true, url: true, title: true, excerpt: true, publishedAt: true, source: { select: { kind: true, radar: true } } },
  });

  // Le même filtre que la collecte : il rattrape ce qui est entré avant lui, ou avant
  // qu'on le resserre.
  const noiseIds = pending.filter((item) => noiseReason(item, item.source.kind)).map((item) => item.id);
  if (noiseIds.length > 0) await db.item.deleteMany({ where: { id: { in: noiseIds } } });

  const noise = new Set(noiseIds);
  const items = pending
    .filter((item) => !noise.has(item.id))
    .map((item) => ({ id: item.id, url: item.url, title: item.title, publishedAt: item.publishedAt, radar: item.source.radar }));
  if (items.length === 0) return { pending: pending.length, noise: noiseIds.length, created: 0 };

  const earliest = Math.min(...items.map((item) => item.publishedAt.getTime()));
  const stories = await db.story.findMany({
    where: { firstSeenAt: { gte: new Date(earliest - CLUSTER_WINDOW_HOURS * HOUR_MS) } },
    select: { id: true, firstSeenAt: true, items: { select: { url: true, title: true } } },
  });

  const { assignments, created } = clusterItems(
    items,
    stories.map((story) => ({
      id: story.id,
      firstSeenAt: story.firstSeenAt,
      urls: story.items.map((item) => item.url),
      titles: story.items.map((item) => item.title),
    })),
    randomUUID,
  );

  await db.$transaction([
    db.story.createMany({ data: created }),
    db.$executeRaw`
      UPDATE "Item" AS i
      SET "storyId" = a.story
      FROM unnest(${assignments.map((a) => a.itemId)}::text[], ${assignments.map((a) => a.storyId)}::text[]) AS a(item, story)
      WHERE i.id = a.item`,
  ]);
  return { pending: pending.length, noise: noiseIds.length, created: created.length };
}

/**
 * Recalcule les histoires de la semaine : après la collecte, et après chaque note de l'IA.
 * Les liens avec tes sujets suivent : un sujet ajouté retrouve ainsi ses histoires de la
 * semaine dès le passage suivant.
 */
export async function rescoreWeek(
  db: PrismaClient,
  now: Date,
): Promise<Pick<RankSummary, "rescored" | "matured" | "topicLinks">> {
  const topics = (await loadTopicRules(db)).map(compileTopic).filter((t): t is CompiledTopic => t !== null);
  const stories = await db.story.findMany({
    where: { firstSeenAt: { gte: new Date(now.getTime() - ACTIVE_DAYS * 24 * HOUR_MS) } },
    select: {
      id: true,
      title: true,
      radar: true,
      firstSeenAt: true,
      sourcesCount: true,
      stage: true,
      type: true,
      importance: true,
      novelty: true,
      depth: true,
      aiRadar: true,
      technos: true,
      score: true,
      topics: { select: { topicId: true, matchedBy: true } },
      items: {
        select: {
          title: true,
          excerpt: true,
          publishedAt: true,
          points: true,
          source: { select: { id: true, type: true, kind: true, radar: true, trust: true, identifier: true, topicId: true } },
        },
      },
    },
  });

  const ranked = stories
    .filter((story) => story.items.length > 0)
    .map((story) => {
      const matches = matchTopics(
        {
          texts: story.items.flatMap((item) => [item.title, item.excerpt ?? ""]),
          technos: story.technos,
          // Seulement les sources officielles du sujet : une recherche HN doit encore passer la règle.
          sourceTopicIds: story.items.flatMap((item) =>
            item.source.topicId && item.source.kind === "OFFICIAL" ? [item.source.topicId] : [],
          ),
        },
        topics,
      );
      const after = rankStory(story.items, story, now, { touchesTopic: matches.length > 0 });
      return { before: story, after, matches };
    });
  const topicLinks = await syncTopicLinks(db, ranked);

  const changed = ranked
    .filter(
      ({ before, after }) =>
        before.title !== after.title ||
        before.radar !== after.radar ||
        before.firstSeenAt.getTime() !== after.firstSeenAt.getTime() ||
        before.sourcesCount !== after.sourcesCount ||
        before.stage !== after.stage ||
        before.type !== after.type ||
        before.score !== after.score,
    );
  if (changed.length === 0) return { rescored: 0, matured: 0, topicLinks };

  const rows = changed.map(({ before, after }) => ({ id: before.id, ...after }));
  // Une seule requête pour toute la semaine. Les dates partent en ISO (UTC), comme Prisma
  // les écrit dans ces colonnes sans fuseau.
  await db.$executeRaw`
    UPDATE "Story" AS s
    SET title = u.title,
        radar = u.radar::"Radar",
        "firstSeenAt" = (u.first::timestamptz AT TIME ZONE 'UTC'),
        "sourcesCount" = u.sources,
        stage = u.stage::"StoryStage",
        type = u.type::"StoryType",
        score = u.score,
        "updatedAt" = (now() AT TIME ZONE 'UTC')
    FROM unnest(
      ${rows.map((r) => r.id)}::text[],
      ${rows.map((r) => r.title)}::text[],
      ${rows.map((r) => r.radar)}::text[],
      ${rows.map((r) => r.firstSeenAt.toISOString())}::text[],
      ${rows.map((r) => r.sourcesCount)}::int[],
      ${rows.map((r) => r.stage)}::text[],
      ${rows.map((r) => r.type)}::text[],
      ${rows.map((r) => r.score)}::float8[]
    ) AS u(id, title, radar, first, sources, stage, type, score)
    WHERE s.id = u.id`;

  return {
    rescored: changed.length,
    matured: changed.filter(({ before, after }) => before.stage === "MATURING" && after.stage !== "MATURING").length,
    topicLinks,
  };
}

type Link = { storyId: string } & ReturnType<typeof matchTopics>[number];

/**
 * Ce qu'il faut ajouter, retirer et corriger pour que les liens histoire–sujet suivent le
 * repérage du passage. Un lien dont la raison change (sa source dédiée est partie, mais le
 * titre nomme encore le sujet) est corrigé, pas recréé. Fonction pure.
 */
export function planTopicLinks(
  ranked: { before: { id: string; topics: { topicId: string; matchedBy: Link["matchedBy"] }[] }; matches: ReturnType<typeof matchTopics> }[],
): { add: Link[]; remove: { storyId: string; topicId: string }[]; update: Link[] } {
  const plan: ReturnType<typeof planTopicLinks> = { add: [], remove: [], update: [] };
  for (const { before, matches } of ranked) {
    const existing = new Map(before.topics.map((link) => [link.topicId, link.matchedBy]));
    const found = new Set(matches.map((match) => match.topicId));
    for (const match of matches) {
      const was = existing.get(match.topicId);
      if (was === undefined) plan.add.push({ storyId: before.id, ...match });
      else if (was !== match.matchedBy) plan.update.push({ storyId: before.id, ...match });
    }
    for (const topicId of existing.keys()) if (!found.has(topicId)) plan.remove.push({ storyId: before.id, topicId });
  }
  return plan;
}

/** Met les liens histoire–sujet en accord avec le repérage du passage. */
async function syncTopicLinks(db: PrismaClient, ranked: Parameters<typeof planTopicLinks>[0]): Promise<RankSummary["topicLinks"]> {
  const plan = planTopicLinks(ranked);
  if (plan.add.length > 0) await db.storyTopic.createMany({ data: plan.add, skipDuplicates: true });
  if (plan.remove.length > 0) await db.storyTopic.deleteMany({ where: { OR: plan.remove } });
  for (const { storyId, topicId, matchedBy } of plan.update) {
    await db.storyTopic.update({ where: { storyId_topicId: { storyId, topicId } }, data: { matchedBy } });
  }
  return { added: plan.add.length, removed: plan.remove.length, updated: plan.update.length };
}

/** Range les articles en attente, puis recalcule les histoires de la semaine. */
export async function rankItems(db: PrismaClient, now = new Date()): Promise<RankSummary> {
  const clustered = await clusterPending(db);
  const rescored = await rescoreWeek(db, now);
  return { ...clustered, ...rescored };
}
