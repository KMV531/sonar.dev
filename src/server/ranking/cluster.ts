import type { Radar } from "@/generated/prisma/enums";
import { urlKey } from "@/server/sources/canonical-url";

// Le regroupement (diagramme 2) : même URL, ou titres proches à 72 h près, donnent une
// seule histoire. La similarité est celle de pg_trgm, refaite ici en TypeScript : une
// fonction pure, testée, et un seul aller-retour avec la base pour tout un passage.

export const CLUSTER_WINDOW_HOURS = 72;
/** Le seuil de pg_trgm retenu par le diagramme 2. */
export const TITLE_SIMILARITY = 0.6;

const HOUR_MS = 60 * 60 * 1000;

/**
 * Les trigrammes d'un texte, comme `show_trgm` de pg_trgm : en minuscules, mot par mot,
 * chaque mot précédé de deux espaces et suivi d'un.
 */
export function trigrams(text: string): Set<string> {
  const result = new Set<string>();
  for (const word of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (!word) continue;
    const chars = [" ", " ", ...word, " "];
    for (let i = 0; i + 3 <= chars.length; i++) result.add(chars.slice(i, i + 3).join(""));
  }
  return result;
}

/** La similarité de pg_trgm : trigrammes communs ÷ trigrammes des deux textes réunis. */
export function similarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let common = 0;
  for (const trigram of a) if (b.has(trigram)) common++;
  return common / (a.size + b.size - common);
}

export type ClusterItem = { id: string; url: string; title: string; publishedAt: Date; radar: Radar };

/** Une histoire existante, avec les URL et les titres de ses articles. */
export type ClusterStory = { id: string; firstSeenAt: Date; urls: string[]; titles: string[] };

export type NewStory = { id: string; title: string; firstSeenAt: Date; radar: Radar };

export type ClusterResult = {
  /** Chaque article et l'histoire qu'il rejoint. */
  assignments: { itemId: string; storyId: string }[];
  /** Les histoires à créer, une par article qui ne ressemble à rien de connu. */
  created: NewStory[];
};

type Candidate = { id: string; firstSeenAt: Date; titles: Set<string>[] };

/** La clé de comparaison d'une URL ; une URL illisible se compare telle quelle. */
function keyOf(url: string): string {
  try {
    return urlKey(url);
  } catch {
    return url;
  }
}

/**
 * Range de nouveaux articles parmi les histoires connues, du plus ancien au plus récent.
 * Un article rejoint l'histoire de la même URL, sinon celle au titre le plus proche
 * (au moins TITLE_SIMILARITY, à CLUSTER_WINDOW_HOURS près), sinon il en ouvre une.
 */
export function clusterItems(items: ClusterItem[], stories: ClusterStory[], newId: () => string): ClusterResult {
  const byUrl = new Map<string, string>();
  const candidates: Candidate[] = stories.map((story) => {
    for (const url of story.urls) byUrl.set(keyOf(url), story.id);
    return { id: story.id, firstSeenAt: story.firstSeenAt, titles: story.titles.map(trigrams) };
  });
  const byId = new Map(candidates.map((candidate) => [candidate.id, candidate]));

  const result: ClusterResult = { assignments: [], created: [] };
  const sorted = [...items].sort((a, b) => a.publishedAt.getTime() - b.publishedAt.getTime());
  for (const item of sorted) {
    const key = keyOf(item.url);
    const words = trigrams(item.title);
    let storyId = byUrl.get(key);

    if (!storyId) {
      let best = TITLE_SIMILARITY;
      for (const candidate of candidates) {
        const gap = Math.abs(item.publishedAt.getTime() - candidate.firstSeenAt.getTime());
        if (gap > CLUSTER_WINDOW_HOURS * HOUR_MS) continue;
        for (const title of candidate.titles) {
          const score = similarity(words, title);
          if (score >= best) {
            best = score;
            storyId = candidate.id;
          }
        }
      }
    }

    if (storyId) {
      byId.get(storyId)?.titles.push(words);
    } else {
      storyId = newId();
      const candidate = { id: storyId, firstSeenAt: item.publishedAt, titles: [words] };
      candidates.push(candidate);
      byId.set(storyId, candidate);
      result.created.push({ id: storyId, title: item.title, firstSeenAt: item.publishedAt, radar: item.radar });
    }
    byUrl.set(key, storyId);
    result.assignments.push({ itemId: item.id, storyId });
  }
  return result;
}
