import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";
import type { TopicRule } from "@/server/ranking/topics";

import { type CatalogTopic, findInCatalog } from "./catalog";

// Tes sujets en base. Un sujet du catalogue est prêt tout de suite : ses alias et ses mots
// de contexte sont écrits à la main. Les autres passeront par Groq (étape 3.2).

/** Ajoute des sujets du catalogue, sans doublon. Rend ceux qui n'y sont pas. */
export async function addCatalogTopics(
  db: PrismaClient,
  userId: string,
  names: string[],
  now: Date,
): Promise<{ added: number; unknown: string[] }> {
  const found: CatalogTopic[] = [];
  const unknown: string[] = [];
  for (const name of names) {
    const entry = findInCatalog(name);
    if (entry) found.push(entry);
    else unknown.push(name);
  }
  const { count } = await db.topic.createMany({
    data: found.map((entry) => ({
      userId,
      name: entry.name,
      aliases: entry.aliases,
      contextTerms: entry.contextTerms,
      preparedAt: now,
    })),
    skipDuplicates: true,
  });
  return { added: count, unknown };
}

/** Les sujets prêts, ceux qui servent à repérer les histoires. */
export async function loadTopicRules(db: PrismaClient): Promise<TopicRule[]> {
  return db.topic.findMany({
    where: { preparedAt: { not: null } },
    select: { id: true, name: true, aliases: true, contextTerms: true },
    orderBy: { name: "asc" },
  });
}
