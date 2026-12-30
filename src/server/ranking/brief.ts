import type { BriefSize, Radar } from "@/generated/prisma/enums";

// Comment le brief est choisi (diagramme 2), parmi les histoires notées de la période :
//   1. tes sujets d'abord, dans la limite de la moitié du brief ;
//   2. au moins 2 par radar actif, si le radar en a ;
//   3. le reste par score, jusqu'au minimum de ton réglage, puis jusqu'au maximum tant
//      que le score reste bon.

/** Court, normal, large : le nombre d'histoires de ton réglage. */
export const BRIEF_SIZES: Record<BriefSize, { min: number; max: number }> = {
  SHORT: { min: 5, max: 8 },
  NORMAL: { min: 10, max: 15 },
  LARGE: { min: 20, max: 25 },
};
export const MIN_PER_RADAR = 2;
/** « Aujourd'hui » : les dernières 24 h, glissantes. */
export const TODAY_HOURS = 24;
/** La note minimale de l'IA, sur 3 : en dessous, l'histoire ne vaut pas ton temps. */
export const MIN_IMPORTANCE = 2;
/**
 * Au-delà du minimum, une histoire n'entre qu'avec ce score : une actu fraîche bien votée
 * l'atteint, une vieille ou peu votée non.
 */
export const EXTRA_SCORE = 0.4;

export type BriefCandidate = { id: string; radar: Radar; score: number; touchesTopic?: boolean };

/** Les histoires du brief, de la meilleure à la moins bonne. */
export function selectBrief<T extends BriefCandidate>(
  candidates: T[],
  settings: { size: BriefSize; radars: Radar[] },
): T[] {
  const { min, max } = BRIEF_SIZES[settings.size];
  const pool = candidates.filter((story) => settings.radars.includes(story.radar)).sort((a, b) => b.score - a.score);
  const chosen = new Set<string>();

  for (const story of pool.filter((s) => s.touchesTopic).slice(0, Math.floor(max / 2))) chosen.add(story.id);

  for (const radar of settings.radars) {
    for (const story of pool.filter((s) => s.radar === radar && !chosen.has(s.id)).slice(0, MIN_PER_RADAR)) {
      if (chosen.size < max) chosen.add(story.id);
    }
  }

  for (const story of pool) {
    if (chosen.size >= max || (chosen.size >= min && story.score < EXTRA_SCORE)) break;
    chosen.add(story.id);
  }
  return pool.filter((story) => chosen.has(story.id));
}
