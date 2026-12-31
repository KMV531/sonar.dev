import type { Depth, Novelty, StoryType } from "@/generated/prisma/enums";

// Le score du diagramme 2, de 0 à 1 :
//   importance × confiance × fraîcheur × (0,6 + 0,2 × votes + 0,2 × sources)
//   puis + 0,15 si l'histoire touche un de tes sujets, sans dépasser 1.

const HOUR = 1;
const DAY = 24 * HOUR;

/** Une actu perd la moitié de sa valeur en 48 h, une version en 14 jours. */
export const HALF_LIFE_HOURS = { news: 48 * HOUR, release: 14 * DAY };
export const TOPIC_BONUS = 0.15;

/** 0,5 puissance (âge ÷ demi-vie). */
export function freshness(ageHours: number, halfLifeHours: number): number {
  return Math.pow(0.5, Math.max(0, ageHours) / halfLifeHours);
}

export function halfLifeOf(type: StoryType | null): number {
  return type === "RELEASE" || type === "MAJOR_RELEASE" ? HALF_LIFE_HOURS.release : HALF_LIFE_HOURS.news;
}

/** log10 des points ÷ 3 : 1 000 points donnent 1. */
export function votesTerm(points: number | null): number {
  if (!points || points <= 1) return 0;
  return Math.min(1, Math.log10(points) / 3);
}

/** (sources − 1) ÷ 3 : 4 sources donnent 1. */
export function sourcesTerm(count: number): number {
  return Math.min(1, Math.max(0, (count - 1) / 3));
}

/** Le niveau d'une version d'après son titre : « Next.js 17.0.0 » est majeure. */
export function releaseLevel(title: string): "major" | "minor" | "patch" | null {
  const match = /(?<![\d.])v?(\d+)\.(\d+)(?:\.(\d+))?(?![\d.])/.exec(title);
  if (!match) return null;
  const [, , minor, patch] = match;
  if (Number(minor) === 0 && (patch === undefined || Number(patch) === 0)) return "major";
  if (patch === undefined || Number(patch) === 0) return "minor";
  return "patch";
}

/**
 * Une préversion d'après le titre de son annonce : « Node.js 27.0.0-alpha.0 (Alpha) »,
 * « PostgreSQL 19 Beta 1 Released! », « Python 3.15.0rc1 ». Des mots entiers, pour ne pas
 * prendre « Alphabet » pour une alpha. Les tags GitHub ont leur propre filtre (github.ts).
 */
export function isPrereleaseTitle(title: string): boolean {
  return /\b(?:alpha|beta|canary|nightly|preview|rc|release candidate)\b|\d(?:a|b|rc)\d+\b/i.test(title);
}

export type ImportanceInput = {
  type: StoryType | null;
  title: string;
  /** La note de l'IA, de 0 à 3 (étape 2). Vide : importance provisoire. */
  importance: number | null;
  novelty: Novelty | null;
  depth: Depth | null;
};

/**
 * L'importance, de 0 à 1. Avec la note de l'IA : note ÷ 3, × 0,5 si redite, × 0,3 si
 * marketing. Sans elle, une importance provisoire, en attendant l'étape 2 : 1 pour tout,
 * sauf les avis de sécurité (0,5 : la plupart touchent de petits paquets) et les versions
 * mineures (0,7) ou correctives (0,4).
 */
export function importanceOf(input: ImportanceInput): number {
  if (input.importance !== null) {
    let value = input.importance / 3;
    if (input.novelty === "REPEAT") value *= 0.5;
    if (input.depth === "MARKETING") value *= 0.3;
    return value;
  }
  if (input.type === "VULNERABILITY") return 0.5;
  if (input.type === "RELEASE") return releaseLevel(input.title) === "patch" ? 0.4 : 0.7;
  return 1;
}

export type ScoreInput = {
  importance: number;
  trust: number;
  freshness: number;
  votes: number;
  sources: number;
  touchesTopic: boolean;
};

export function storyScore(input: ScoreInput): number {
  const base = input.importance * input.trust * input.freshness * (0.6 + 0.2 * input.votes + 0.2 * input.sources);
  return Math.min(1, base + (input.touchesTopic ? TOPIC_BONUS : 0));
}
