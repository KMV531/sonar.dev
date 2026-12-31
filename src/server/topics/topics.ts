import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";
import type { TopicRule } from "@/server/ranking/topics";

import { findInCatalog } from "./catalog";
import { type PreparedTopic, prepareTopic } from "./prepare";
import { cleanTerms, normalizeName, planTopicSet } from "./rules";

// Tes sujets en base. Ajouter, retirer ou modifier un sujet ne lance rien : le passage
// suivant de la collecte lit ses sources dédiées sur 7 jours, et le tri relie déjà les
// histoires de la semaine (pas de fonction backfill, décidé le 30 décembre 2026).

const MAX_ALIASES = 8;
const MAX_CONTEXT_TERMS = 12;

/** Ce que l'IA ou le catalogue a préparé, tel qu'il s'enregistre. */
const topicData = (prepared: Omit<PreparedTopic, "via" | "reason" | "rejected">) => ({
  name: prepared.name,
  aliases: prepared.aliases,
  contextTerms: prepared.contextTerms,
  radar: prepared.radar,
  repo: prepared.repo,
  packages: prepared.packages,
  feed: prepared.feed,
});

/**
 * Le sujet que tu suis déjà sous ce nom ou un de ses alias, sans tenir compte de la casse ni
 * de la ponctuation (« nextjs » est Next.js). Vérifié avant tout appel à Groq.
 */
export async function findFollowedTopic(db: PrismaClient, userId: string, typed: string): Promise<{ id: string; name: string } | null> {
  const wanted = normalizeName(findInCatalog(typed)?.name ?? typed);
  if (!wanted) return null;
  const topics = await db.topic.findMany({ where: { userId }, select: { id: true, name: true, aliases: true } });
  return topics.find((topic) => [topic.name, ...topic.aliases].some((name) => normalizeName(name) === wanted)) ?? null;
}

/** Enregistre un sujet préparé, prêt tout de suite. Null s'il existe déjà sous ce nom. */
export async function createTopic(db: PrismaClient, userId: string, prepared: PreparedTopic, now: Date): Promise<{ id: string } | null> {
  const { count } = await db.topic.createMany({
    data: [{ userId, ...topicData(prepared), preparedAt: now }],
    skipDuplicates: true,
  });
  if (count === 0) return null;
  return db.topic.findUniqueOrThrow({ where: { userId_name: { userId, name: prepared.name } }, select: { id: true } });
}

/** Au plus, par premier lancement : chaque sujet inconnu coûte un appel à Groq (10 par minute). */
export const MAX_NEW_UNKNOWN_TOPICS = 5;

/**
 * Tes sujets deviennent exactement ceux choisis : ceux qui y sont restent tels quels (avec
 * tes alias), les nouveaux sont préparés (catalogue, sinon Groq), les autres sont retirés.
 * Au-delà de 5 sujets inconnus d'un coup, le reste est laissé de côté et rendu.
 */
export async function setTopics(
  db: PrismaClient,
  userId: string,
  wanted: string[],
  options: { apiKey: string; githubToken: string; now: Date; fetch?: typeof fetch },
): Promise<{ added: PreparedTopic[]; removed: string[]; skipped: string[] }> {
  const current = await db.topic.findMany({ where: { userId }, select: { id: true, name: true, aliases: true } });
  const plan = planTopicSet(current, wanted, (name) => findInCatalog(name)?.name ?? name);
  const added: PreparedTopic[] = [];
  const skipped: string[] = [];
  let unknown = 0;
  for (const name of plan.add) {
    if (!findInCatalog(name) && ++unknown > MAX_NEW_UNKNOWN_TOPICS) {
      skipped.push(name);
      continue;
    }
    const prepared = await prepareTopic(name, options);
    if (await createTopic(db, userId, prepared, options.now)) added.push(prepared);
  }
  if (plan.remove.length > 0) {
    await db.topic.deleteMany({ where: { userId, id: { in: plan.remove.map((topic) => topic.id) } } });
  }
  return { added, removed: plan.remove.map((topic) => topic.name), skipped };
}

/** Ajoute des sujets du catalogue, sans doublon. Rend ceux qui n'y sont pas. */
export async function addCatalogTopics(
  db: PrismaClient,
  userId: string,
  names: string[],
  now: Date,
): Promise<{ added: number; unknown: string[] }> {
  const found = names.map((name) => findInCatalog(name));
  const { count } = await db.topic.createMany({
    data: found.flatMap((entry) => (entry ? [{ userId, ...topicData(entry), preparedAt: now }] : [])),
    skipDuplicates: true,
  });
  return { added: count, unknown: names.filter((_, index) => !found[index]) };
}

/** Retire un de tes sujets. Ses liens avec les histoires partent avec lui ; ses sources s'arrêtent. */
export async function removeTopic(db: PrismaClient, userId: string, topicId: string): Promise<string | null> {
  const topic = await db.topic.findFirst({ where: { id: topicId, userId }, select: { name: true } });
  if (!topic) return null;
  await db.topic.delete({ where: { id: topicId } });
  return topic.name;
}

/** Tes alias et mots de contexte, écrits à la main. Il faut au moins un alias. */
export async function updateTopicTerms(
  db: PrismaClient,
  userId: string,
  topicId: string,
  terms: { aliases: string[]; contextTerms: string[] },
): Promise<{ name: string; aliases: string[]; contextTerms: string[] } | null> {
  const aliases = cleanTerms(terms.aliases, MAX_ALIASES);
  const contextTerms = cleanTerms(terms.contextTerms, MAX_CONTEXT_TERMS);
  if (aliases.length === 0) return null;
  const { count } = await db.topic.updateMany({ where: { id: topicId, userId }, data: { aliases, contextTerms } });
  if (count === 0) return null;
  const { name } = await db.topic.findUniqueOrThrow({ where: { id: topicId }, select: { name: true } });
  return { name, aliases, contextTerms };
}

/** Les sujets prêts, ceux qui servent à repérer les histoires. */
export async function loadTopicRules(db: PrismaClient): Promise<TopicRule[]> {
  return db.topic.findMany({
    where: { preparedAt: { not: null } },
    select: { id: true, name: true, aliases: true, contextTerms: true },
    orderBy: { name: "asc" },
  });
}
