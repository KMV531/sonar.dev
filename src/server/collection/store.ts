import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";
import type { RawItem } from "@/server/sources";

/** Au-delà de 7 jours, un article n'entre plus : c'est aussi la fenêtre du rattrapage. */
export const MAX_AGE_DAYS = 7;
const MAX_TITLE_LENGTH = 300;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Les articles assez récents pour entrer. Une date dans le futur (fuseau mal déclaré)
 * est ramenée à maintenant, pour ne pas fausser la fraîcheur.
 */
export function keepRecent(items: RawItem[], now: Date, maxAgeDays = MAX_AGE_DAYS): RawItem[] {
  const oldest = now.getTime() - maxAgeDays * DAY_MS;
  return items
    .filter((item) => item.publishedAt.getTime() >= oldest)
    .map((item) => (item.publishedAt > now ? { ...item, publishedAt: now } : item));
}

export type StoreStats = { inserted: number; pointsUpdated: number };

/**
 * Enregistre les nouveaux articles d'une source (une URL ne revient pas deux fois dans la
 * même source), et met à jour les votes de ceux qu'on connaît déjà : la maturation en a
 * besoin. La même URL dans une autre source est un autre article, de la même histoire.
 */
export async function storeItems(db: PrismaClient, sourceId: string, items: RawItem[]): Promise<StoreStats> {
  if (items.length === 0) return { inserted: 0, pointsUpdated: 0 };

  const { count: inserted } = await db.item.createMany({
    data: items.map((item) => ({
      sourceId,
      url: item.url,
      title: item.title.slice(0, MAX_TITLE_LENGTH),
      excerpt: item.excerpt,
      publishedAt: item.publishedAt,
      points: item.points,
    })),
    skipDuplicates: true,
  });

  // Une seule requête pour tous les votes, et seulement ceux qui ont changé.
  const voted = items.filter((item) => item.points !== null);
  let pointsUpdated = 0;
  if (voted.length > 0) {
    pointsUpdated = await db.$executeRaw`
      UPDATE "Item" AS i
      SET points = v.points
      FROM unnest(${voted.map((item) => item.url)}::text[], ${voted.map((item) => item.points)}::int[]) AS v(url, points)
      WHERE i."sourceId" = ${sourceId} AND i.url = v.url AND i.points IS DISTINCT FROM v.points`;
  }
  return { inserted, pointsUpdated };
}
