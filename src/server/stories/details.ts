import "server-only";

import type { PrismaClient, SourceType } from "@/generated/prisma/client";
import { chatJson, GroqRateLimitError, GroqResponseError, MODELS } from "@/server/ai/groq";
import { detailsPrompt } from "@/server/ai/prompts/details";
import { detailsSchema, readStoryDetails, type StoryDetails } from "@/server/ai/schemas";
import { tooTechnicalTitles } from "@/server/feedback/feedback";
import { fetchArticleText } from "@/server/sources/article";

// Le détail d'une histoire (étape 2.3), écrit à sa première ouverture puis gardé en base :
// les ouvertures suivantes ne coûtent rien. Les articles sont relus pour l'occasion, pas
// gardés.

/** Sources numérotées dans le détail : les plus sûres. */
const MAX_SOURCES = 4;
/** Articles relus en entier, avec plus de place pour le premier, le plus sûr. */
const ARTICLE_CHARS = [4000, 1500];

export type DetailsResult =
  | { status: "ready"; details: StoryDetails }
  | { status: "unavailable"; reason: "quota" | "error" }
  | { status: "missing" };

type Options = { apiKey: string; now: Date; fetch?: typeof fetch };

const PLATFORMS: Partial<Record<SourceType, { name: string; host: string }>> = {
  HACKERNEWS: { name: "Hacker News", host: "news.ycombinator.com" },
  LOBSTERS: { name: "Lobsters", host: "lobste.rs" },
  DEVTO: { name: "dev.to", host: "dev.to" },
};

/**
 * Le nom d'une source dans le détail. Un article relayé par des discussions porte le nom de
 * son site : « wakefield.co · via Hacker News, Lobsters ».
 */
export function sourceLabel(url: string, sources: { name: string; type: SourceType }[]): string {
  const platforms = sources.map((source) => PLATFORMS[source.type]);
  const others = sources.filter((source) => !PLATFORMS[source.type]).map((source) => source.name);
  if (others.length > 0) return [...new Set(others)].join(", ");
  const names = [...new Set(platforms.map((platform) => platform?.name ?? ""))].filter(Boolean);
  let host = "";
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return names.join(", ");
  }
  return platforms.some((platform) => platform?.host === host) ? names.join(", ") : `${host} · via ${names.join(", ")}`;
}

/** Les numéros cités, gardés seulement s'ils existent, sans doublons. */
export function cleanCitations(sources: number[], count: number): number[] {
  return [...new Set(sources.filter((n) => Number.isInteger(n) && n >= 1 && n <= count))].sort((a, b) => a - b);
}

export async function getOrWriteDetails(db: PrismaClient, storyId: string, { apiKey, now, fetch }: Options): Promise<DetailsResult> {
  const story = await db.story.findUnique({
    where: { id: storyId },
    select: {
      title: true,
      details: true,
      items: { select: { url: true, title: true, excerpt: true, points: true, source: { select: { name: true, type: true, trust: true } } } },
    },
  });
  if (!story) return { status: "missing" };
  const existing = readStoryDetails(story.details);
  if (existing) return { status: "ready", details: existing };

  // Une source par URL : un article relayé par HN et Lobsters n'en fait qu'une.
  const byUrl = new Map<string, (typeof story.items)[number][]>();
  for (const item of [...story.items].sort((a, b) => b.source.trust - a.source.trust || (b.points ?? 0) - (a.points ?? 0))) {
    byUrl.set(item.url, [...(byUrl.get(item.url) ?? []), item]);
  }
  const groups = [...byUrl.values()].slice(0, MAX_SOURCES);
  const items = groups.map((group) => group[0]);

  // Les articles eux-mêmes : une discussion HN n'en est pas un, son extrait suffit.
  let read = 0;
  const texts = await Promise.all(
    items.map((item) => {
      const isArticle = !item.url.startsWith("https://news.ycombinator.com/");
      const chars = isArticle ? ARTICLE_CHARS[read++] : undefined;
      return chars ? fetchArticleText(item.url, { maxChars: chars, fetch }) : Promise.resolve(null);
    }),
  );
  const sources = items.map((item, index) => ({
    n: index + 1,
    name: item.source.name,
    title: item.title,
    text: texts[index] ?? (item.excerpt && !/^https?:\/\//.test(item.excerpt) ? item.excerpt : null),
  }));

  const tooTechnical = await tooTechnicalTitles(db);
  const ask = () =>
    chatJson({
      apiKey,
      model: MODELS.writing,
      ...detailsPrompt(story.title, sources, tooTechnical),
      schema: detailsSchema,
      schemaName: "detail",
      reasoningEffort: "medium",
      maxTokens: 3000,
      fetch,
    });
  let data: Awaited<ReturnType<typeof ask>>["data"];
  try {
    data = (
      await ask().catch((error: unknown) => {
        if (error instanceof GroqResponseError) return ask();
        throw error;
      })
    ).data;
  } catch (error) {
    if (error instanceof GroqRateLimitError) return { status: "unavailable", reason: "quota" };
    if (error instanceof GroqResponseError) return { status: "unavailable", reason: "error" };
    throw error;
  }

  const details: StoryDetails = {
    resume: data.resume.trim(),
    faits: data.faits
      .map((fait) => ({ texte: fait.texte.trim(), sources: cleanCitations(fait.sources, items.length) }))
      .filter((fait) => fait.texte),
    pourquoi: data.pourquoi.trim(),
    glossaire: data.glossaire
      .map((entry) => ({ terme: entry.terme.trim(), definition: entry.definition.trim() }))
      .filter((entry) => entry.terme && entry.definition),
    sources: groups.map((group) => ({
      url: group[0].url,
      titre: group[0].title,
      nom: sourceLabel(group[0].url, group.map((item) => item.source)),
    })),
    ecritLe: now.toISOString(),
  };
  // Un détail incomplet n'est pas gardé : la prochaine ouverture réessaiera.
  if (!readStoryDetails(details)) return { status: "unavailable", reason: "error" };
  await db.story.update({ where: { id: storyId }, data: { details } });
  return { status: "ready", details };
}
