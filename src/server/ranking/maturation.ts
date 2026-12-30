import type { SourceType } from "@/generated/prisma/enums";

// La maturation (diagramme 2) : une discussion attend ses votes avant d'entrer dans
// l'entonnoir. Ses votes sont relus à chaque passage, tant que sa source la rend encore
// (48 h pour les recherches HN). Les sources officielles et les blogs passent tout de suite.

/**
 * Les seuils, relevés sur les 7 premiers jours de collecte (30 décembre 2026) : médiane de
 * 84 points pour la une de HN, 16 pour Lobsters, 67 réactions pour le top de dev.to, mais
 * 2 à 3 points pour les recherches HN par thème, qui ramènent beaucoup d'articles sans écho.
 */
export const VOTE_THRESHOLDS: Partial<Record<SourceType, number>> = {
  HACKERNEWS: 30,
  LOBSTERS: 10,
  DEVTO: 20,
};

/** Une source de discussions : ses articles n'entrent qu'avec assez de votes. */
export function isDiscussion(type: SourceType): boolean {
  return VOTE_THRESHOLDS[type] !== undefined;
}

/** Une histoire passe dès qu'un de ses articles passe : officiel, blog, ou assez de votes. */
export function hasMatured(items: { sourceType: SourceType; points: number | null }[]): boolean {
  return items.some((item) => {
    const threshold = VOTE_THRESHOLDS[item.sourceType];
    return threshold === undefined || (item.points ?? 0) >= threshold;
  });
}
