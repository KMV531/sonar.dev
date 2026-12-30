import type { Depth, Novelty, Radar, SourceKind, SourceType, StoryStage, StoryType } from "@/generated/prisma/enums";

import { hasMatured, isDiscussion } from "./maturation";
import { freshness, halfLifeOf, importanceOf, releaseLevel, sourcesTerm, storyScore, votesTerm } from "./score";

// Ce qu'une histoire devient à chaque passage, d'après ses articles : son titre, son
// radar, ses sources, son étape et son score. Recalculé à chaque passage, puisque la
// fraîcheur baisse et que les votes montent.

const HOUR_MS = 60 * 60 * 1000;

export type StoryItem = {
  title: string;
  publishedAt: Date;
  points: number | null;
  source: { id: string; type: SourceType; kind: SourceKind; radar: Radar; trust: number; identifier: string };
};

export type StoryState = {
  stage: StoryStage;
  type: StoryType | null;
  /** Le radar lu par l'IA (étape 2), vide avant sa note. */
  aiRadar: Radar | null;
  importance: number | null;
  novelty: Novelty | null;
  depth: Depth | null;
};

export type RankedStory = {
  title: string;
  radar: Radar;
  firstSeenAt: Date;
  sourcesCount: number;
  stage: StoryStage;
  type: StoryType | null;
  /** Vide tant que l'histoire mûrit : elle n'est pas encore candidate au brief. */
  score: number | null;
};

/**
 * Les flux qui parlent de tout (la une de HN, Lobsters, dev.to) sont rangés dans Web par
 * défaut : le radar d'une histoire vient d'abord de ses autres sources.
 */
export function isGeneralist(source: Pick<StoryItem["source"], "type" | "identifier">): boolean {
  return source.type === "LOBSTERS" || source.type === "DEVTO" || (source.type === "HACKERNEWS" && source.identifier === "front_page");
}

/** Une même plateforme ne compte qu'une fois : la une de HN et une recherche HN, c'est HN. */
function outletOf(source: StoryItem["source"]): string {
  return isDiscussion(source.type) ? source.type : source.id;
}

/** Le type qu'on peut déduire sans l'IA : une faille, une version. */
function typeFromSources(items: StoryItem[], title: string): StoryType | null {
  if (items.some((item) => item.source.type === "GITHUB_ADVISORIES" || item.source.type === "OSV")) return "VULNERABILITY";
  if (items.some((item) => item.source.type === "GITHUB_RELEASES")) {
    return releaseLevel(title) === "major" ? "MAJOR_RELEASE" : "RELEASE";
  }
  return null;
}

/** Le titre à afficher : celui de la source la plus sûre, puis le plus voté, puis le premier. */
function bestItem(items: StoryItem[]): StoryItem {
  return [...items].sort(
    (a, b) =>
      b.source.trust - a.source.trust ||
      (b.points ?? 0) - (a.points ?? 0) ||
      a.publishedAt.getTime() - b.publishedAt.getTime(),
  )[0];
}

/**
 * `timeless` : le score sans la fraîcheur, pour classer une période entière (« Cette
 * semaine », « Depuis ta dernière visite ») sans écraser ce qui date de quelques jours.
 */
export function rankStory(
  items: StoryItem[],
  state: StoryState,
  now: Date,
  { timeless = false, touchesTopic = false } = {},
): RankedStory {
  if (items.length === 0) throw new Error("Une histoire sans article ne se range pas.");
  const byDate = [...items].sort((a, b) => a.publishedAt.getTime() - b.publishedAt.getTime());
  const firstSeenAt = byDate[0].publishedAt;
  const title = bestItem(items).title;
  // Une source spécialisée dit le radar ; sinon l'IA, qui a lu l'histoire ; sinon le flux.
  const radar = byDate.find((item) => !isGeneralist(item.source))?.source.radar ?? state.aiRadar ?? byDate[0].source.radar;
  const sourcesCount = new Set(items.map((item) => outletOf(item.source))).size;
  const type = typeFromSources(items, title) ?? state.type;

  const matured = hasMatured(items.map((item) => ({ sourceType: item.source.type, points: item.points })));
  // Une histoire qui a passé la maturation ne revient jamais en arrière.
  const stage: StoryStage = state.stage === "MATURING" ? (matured ? "SCORED" : "MATURING") : state.stage;
  if (stage === "MATURING") return { title, radar, firstSeenAt, sourcesCount, stage, type, score: null };

  // Seules les discussions ont des votes : sur un article RSS, ils viendraient d'ailleurs.
  const points = Math.max(0, ...items.filter((item) => isDiscussion(item.source.type)).map((item) => item.points ?? 0));
  const score = storyScore({
    importance: importanceOf({ type, title, importance: state.importance, novelty: state.novelty, depth: state.depth }),
    trust: Math.max(...items.map((item) => item.source.trust)),
    freshness: timeless ? 1 : freshness((now.getTime() - firstSeenAt.getTime()) / HOUR_MS, halfLifeOf(type)),
    votes: votesTerm(points),
    sources: sourcesTerm(sourcesCount),
    touchesTopic,
  });
  return { title, radar, firstSeenAt, sourcesCount, stage, type, score };
}
