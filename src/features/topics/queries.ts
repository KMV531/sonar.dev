import "server-only";

import { getDb } from "@/server/db";
import { findInCatalog, SUGGESTED_TOPICS } from "@/server/topics/catalog";
import { hnTerms } from "@/server/topics/sources";

import { type TopicSetting, type TopicsSettings, watchLabels } from "./view";

// Les lectures de la section « Tes sujets » des réglages.

const DAY_MS = 24 * 60 * 60 * 1000;

export async function getTopicsSettings(userId: string, now: Date): Promise<TopicsSettings> {
  const since = new Date(now.getTime() - 7 * DAY_MS);
  const topics = await getDb().topic.findMany({
    where: { userId },
    select: {
      id: true,
      name: true,
      aliases: true,
      contextTerms: true,
      repo: true,
      packages: true,
      feed: true,
      _count: { select: { stories: { where: { story: { firstSeenAt: { gte: since } } } } } },
    },
    orderBy: { name: "asc" },
  });
  const settings = topics.map(
    (topic): TopicSetting => ({
      id: topic.id,
      name: topic.name,
      aliases: topic.aliases,
      contextTerms: topic.contextTerms,
      watches: watchLabels({ ...topic, hnTerms: hnTerms(topic) }),
      official: Boolean(topic.repo || topic.packages.length > 0 || topic.feed),
      storiesThisWeek: topic._count.stories,
    }),
  );
  const followed = new Set(topics.map((topic) => topic.name));
  return {
    watched: settings.filter((topic) => topic.official),
    newsOnly: settings.filter((topic) => !topic.official),
    suggestions: SUGGESTED_TOPICS.filter((name) => !followed.has(findInCatalog(name)?.name ?? name)),
  };
}
