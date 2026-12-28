import "server-only";

import type { PrismaClient, Source } from "@/generated/prisma/client";
import { RADAR_SOURCES, type SourceDefinition, TRUST_BY_KIND } from "@/server/sources";

// Les sources des radars vivent dans le code (radars.ts) ; la table Source garde leur état :
// ETag, échecs, confiance ajustée par tes retours. Chaque passage aligne l'une sur l'autre.

type ExistingSource = Pick<Source, "id" | "type" | "identifier" | "name" | "radar" | "kind">;

export type SyncPlan = {
  create: SourceDefinition[];
  update: { id: string; data: Pick<SourceDefinition, "name" | "radar" | "kind"> }[];
};

const keyOf = (source: { type: string; identifier: string }) => `${source.type}:${source.identifier}`;

/** Ce qu'il faut créer ou mettre à jour. La confiance n'est jamais écrasée : tes retours l'ajustent. */
export function planSourceSync(existing: ExistingSource[], definitions: SourceDefinition[]): SyncPlan {
  const byKey = new Map(existing.map((source) => [keyOf(source), source]));
  const plan: SyncPlan = { create: [], update: [] };
  for (const definition of definitions) {
    const current = byKey.get(keyOf(definition));
    if (!current) {
      plan.create.push(definition);
    } else if (
      current.name !== definition.name ||
      current.radar !== definition.radar ||
      current.kind !== definition.kind
    ) {
      plan.update.push({
        id: current.id,
        data: { name: definition.name, radar: definition.radar, kind: definition.kind },
      });
    }
  }
  return plan;
}

/** Aligne la table sur radars.ts et rend les lignes des sources à collecter. */
export async function syncRadarSources(db: PrismaClient): Promise<Source[]> {
  const existing = await db.source.findMany();
  const plan = planSourceSync(existing, RADAR_SOURCES);
  if (plan.create.length > 0) {
    await db.source.createMany({
      data: plan.create.map((definition) => ({ ...definition, trust: TRUST_BY_KIND[definition.kind] })),
      skipDuplicates: true,
    });
  }
  for (const { id, data } of plan.update) {
    await db.source.update({ where: { id }, data });
  }
  // Les sources retirées de radars.ts restent en base (leurs articles aussi), mais ne sont
  // plus collectées. Les sources de tes sujets s'ajouteront ici à l'étape 3.
  const wanted = new Set(RADAR_SOURCES.map(keyOf));
  const rows = plan.create.length > 0 || plan.update.length > 0 ? await db.source.findMany() : existing;
  return rows.filter((row) => wanted.has(keyOf(row)));
}
