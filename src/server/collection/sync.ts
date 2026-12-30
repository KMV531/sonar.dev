import "server-only";

import type { PrismaClient, Source } from "@/generated/prisma/client";
import { RADAR_SOURCES, type SourceDefinition, TRUST_BY_KIND } from "@/server/sources";
import { allSourceDefinitions } from "@/server/topics/sources";

// Les sources vivent dans le code : celles des radars dans radars.ts, celles de tes sujets
// déduites de leurs champs (server/topics/sources.ts). La table Source garde leur état :
// ETag, échecs, confiance ajustée par tes retours. Chaque passage aligne l'une sur l'autre.

type ExistingSource = Pick<Source, "id" | "type" | "identifier" | "name" | "radar" | "kind" | "topicId">;

type SyncedFields = Pick<SourceDefinition, "name" | "radar" | "kind"> & { topicId: string | null };

export type SyncPlan = {
  create: SourceDefinition[];
  update: { id: string; data: SyncedFields }[];
};

const keyOf = (source: { type: string; identifier: string }) => `${source.type}:${source.identifier}`;

/** Ce qu'il faut créer ou mettre à jour. La confiance n'est jamais écrasée : tes retours l'ajustent. */
export function planSourceSync(existing: ExistingSource[], definitions: SourceDefinition[]): SyncPlan {
  const byKey = new Map(existing.map((source) => [keyOf(source), source]));
  const plan: SyncPlan = { create: [], update: [] };
  for (const definition of definitions) {
    const current = byKey.get(keyOf(definition));
    const topicId = definition.topicId ?? null;
    if (!current) {
      plan.create.push(definition);
    } else if (
      current.name !== definition.name ||
      current.radar !== definition.radar ||
      current.kind !== definition.kind ||
      (current.topicId ?? null) !== topicId
    ) {
      plan.update.push({
        id: current.id,
        data: { name: definition.name, radar: definition.radar, kind: definition.kind, topicId },
      });
    }
  }
  return plan;
}

/**
 * Aligne la table sur les radars et tes sujets prêts, et rend les lignes des sources à
 * collecter, dans l'ordre des définitions : les recherches HN des sujets s'intercalent
 * ainsi entre leurs autres sources, au lieu de partir toutes en même temps.
 */
export async function syncSources(db: PrismaClient): Promise<Source[]> {
  const topics = await db.topic.findMany({
    where: { preparedAt: { not: null } },
    select: { id: true, name: true, radar: true, aliases: true, repo: true, packages: true, feed: true },
    orderBy: { createdAt: "asc" },
  });
  const definitions = allSourceDefinitions(RADAR_SOURCES, topics);
  const existing = await db.source.findMany();
  const plan = planSourceSync(existing, definitions);
  if (plan.create.length > 0) {
    await db.source.createMany({
      data: plan.create.map(({ topicId, ...definition }) => ({
        ...definition,
        topicId: topicId ?? null,
        trust: TRUST_BY_KIND[definition.kind],
      })),
      skipDuplicates: true,
    });
  }
  for (const { id, data } of plan.update) {
    await db.source.update({ where: { id }, data });
  }
  // Les sources retirées (de radars.ts, ou d'un sujet que tu ne suis plus) restent en base
  // avec leurs articles, mais ne sont plus collectées.
  const order = new Map(definitions.map((definition, index) => [keyOf(definition), index]));
  const rows = plan.create.length > 0 || plan.update.length > 0 ? await db.source.findMany() : existing;
  return rows
    .filter((row) => order.has(keyOf(row)))
    .sort((a, b) => (order.get(keyOf(a)) ?? 0) - (order.get(keyOf(b)) ?? 0));
}
