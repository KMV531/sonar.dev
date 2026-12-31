import "server-only";

import type { BriefSize, Radar } from "@/generated/prisma/enums";
import { getDb } from "@/server/db";
import { CATCH_UP_SIZE, isVisible, MIN_IMPORTANCE, selectBrief } from "@/server/ranking/brief";
import { rankStory } from "@/server/ranking/story";

import { type BriefFilter, type BriefPeriod, PERIODS, type StoryView, toStoryView } from "./view";

// Les lectures du brief. Rien n'est écrit ici : rank-items a déjà noté les histoires, la
// page choisit celles de la période à chaque visite.

const HOUR_MS = 60 * 60 * 1000;
/** Une source en panne après 5 échecs d'affilée (voir Source.errorCount). */
const DOWN_AFTER_ERRORS = 5;

export type Brief = {
  period: BriefPeriod;
  /** Les histoires affichées, filtrées par radar si un radar est choisi. */
  stories: StoryView[];
  /** Combien d'histoires de la liste (avant le filtre) par radar, et touchant tes sujets. */
  countsByRadar: Record<Radar, number>;
  topicsCount: number;
  /** Vrai si tu as des sujets : le reste s'affiche alors comme « culture générale ». */
  hasTopics: boolean;
  total: number;
  /** Les histoires notées de la période qui ne sont pas dans le brief. */
  others: number;
  /** Pour la vue « Depuis » : ce que sonar a lu et noté pendant ton absence. */
  absence: { items: number; scored: number } | null;
};

export type BriefSettings = {
  briefSize: BriefSize;
  radars: Radar[];
  onboardedAt: Date | null;
  lastSeenAt: Date | null;
  previousVisitAt: Date | null;
};

/** Tes réglages du brief et tes visites : la page en a besoin avant de choisir la vue. */
export async function getBriefSettings(userId: string): Promise<BriefSettings> {
  return getDb().user.findUniqueOrThrow({
    where: { id: userId },
    select: { briefSize: true, radars: true, onboardedAt: true, lastSeenAt: true, previousVisitAt: true },
  });
}

export async function getBrief({
  userId,
  settings,
  period,
  catchUpSince,
  radar,
  showAll,
  now,
}: {
  userId: string;
  settings: Pick<BriefSettings, "briefSize" | "radars">;
  period: BriefPeriod;
  /** Le début de la vue « Depuis » (visit.ts). */
  catchUpSince: Date | null;
  radar: BriefFilter | null;
  showAll: boolean;
  now: Date;
}): Promise<Brief> {
  const db = getDb();
  const since = period === "since" ? (catchUpSince ?? now) : new Date(now.getTime() - PERIODS[period].hours * HOUR_MS);
  const [topicTotal, stories, absence] = await Promise.all([
    db.topic.count({ where: { userId } }),
    db.story.findMany({
      // Seulement ce que l'IA a noté 2 ou 3 : une histoire pas encore notée attend son lot.
      // Une histoire « Pas pour moi » ne revient pas.
      where: {
        stage: { not: "MATURING" },
        importance: { gte: MIN_IMPORTANCE },
        score: { not: null },
        firstSeenAt: { gte: since },
        userStories: { none: { userId, status: "DISMISSED" } },
      },
      select: {
        id: true,
        title: true,
        radar: true,
        type: true,
        stage: true,
        importance: true,
        novelty: true,
        depth: true,
        aiRadar: true,
        score: true,
        firstSeenAt: true,
        card: true,
        topics: { select: { topic: { select: { name: true } } } },
        userStories: { where: { userId }, select: { status: true, reason: true } },
        items: {
          select: {
            url: true,
            title: true,
            excerpt: true,
            points: true,
            publishedAt: true,
            source: { select: { id: true, name: true, type: true, kind: true, radar: true, trust: true, identifier: true } },
          },
        },
      },
    }),
    period === "since"
      ? Promise.all([
          db.item.count({ where: { createdAt: { gte: since } } }),
          db.story.count({ where: { firstSeenAt: { gte: since }, importance: { not: null } } }),
        ]).then(([items, scored]) => ({ items, scored }))
      : null,
  ]);

  // Aujourd'hui : le score de rank-items, fraîcheur comprise. Sur la semaine et depuis ta
  // visite, la fraîcheur écraserait tout ce qui date de plus d'un jour : on classe sans
  // elle (diagramme 2).
  const candidates = stories
    .filter((story) => story.items.length > 0)
    .map((story) => {
      const touchesTopic = story.topics.length > 0;
      return {
        story,
        id: story.id,
        radar: story.radar,
        touchesTopic,
        score:
          period === "today"
            ? (story.score ?? 0)
            : (rankStory(story.items, story, now, { timeless: true, touchesTopic }).score ?? 0),
      };
    });
  const selected = selectBrief(candidates, {
    size: settings.briefSize,
    radars: settings.radars,
    limits: period === "since" ? { min: CATCH_UP_SIZE, max: CATCH_UP_SIZE } : undefined,
  });
  const visible = candidates.filter((c) => isVisible(c, settings.radars));
  const list = showAll ? [...visible].sort((a, b) => b.score - a.score) : selected;

  const countsByRadar: Record<Radar, number> = { WEB: 0, MOBILE: 0, AI: 0 };
  for (const entry of list) countsByRadar[entry.radar]++;
  const matchesFilter = (entry: (typeof list)[number]) =>
    !radar || (radar === "TOPICS" ? entry.touchesTopic : entry.radar === radar);

  return {
    period,
    stories: list.filter(matchesFilter).map((entry) => toStoryView(entry.story, now)),
    countsByRadar,
    topicsCount: list.filter((entry) => entry.touchesTopic).length,
    hasTopics: topicTotal > 0,
    total: list.length,
    others: visible.length - selected.length,
    absence,
  };
}

export type CollectionStatus = {
  lastCollectedAt: Date | null;
  sources: number;
  down: string[];
  week: { items: number; stories: number; scored: number };
  /** Histoires sorties de maturation qui attendent leur lot chez Groq. */
  awaitingNotes: number;
};

/** L'état de la collecte, pour le voir d'un coup d'œil : la dernière, les pannes, la semaine. */
export async function getCollectionStatus(now: Date): Promise<CollectionStatus> {
  const db = getDb();
  const weekAgo = new Date(now.getTime() - 7 * 24 * HOUR_MS);
  const [last, sources, down, items, stories, scored, awaitingNotes] = await Promise.all([
    db.source.aggregate({ _max: { lastFetchedAt: true } }),
    db.source.count(),
    db.source.findMany({ where: { errorCount: { gte: DOWN_AFTER_ERRORS } }, select: { name: true }, orderBy: { name: "asc" } }),
    db.item.count({ where: { createdAt: { gte: weekAgo } } }),
    db.story.count({ where: { firstSeenAt: { gte: weekAgo } } }),
    db.story.count({ where: { firstSeenAt: { gte: weekAgo }, importance: { not: null } } }),
    db.story.count({ where: { firstSeenAt: { gte: weekAgo }, stage: { not: "MATURING" }, scoredAt: null } }),
  ]);
  return {
    lastCollectedAt: last._max.lastFetchedAt,
    sources,
    down: down.map((source) => source.name),
    week: { items, stories, scored },
    awaitingNotes,
  };
}
