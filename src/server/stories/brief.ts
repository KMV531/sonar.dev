import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";
import { MIN_IMPORTANCE, selectBrief, TODAY_HOURS } from "@/server/ranking/brief";

// Le brief du jour, marqué en base (diagramme 5) : write-cards sait ainsi quelles cartes
// écrire. Le marquage ne s'enlève pas : une histoire qui a été dans un brief garde sa
// carte, même si elle en sort. La page, elle, choisit le brief à chaque visite.

const HOUR_MS = 60 * 60 * 1000;

export async function markTodaysBrief(db: PrismaClient, now: Date): Promise<{ selected: number; marked: number }> {
  // sonar n'a qu'un utilisateur : toi. Sans compte, pas de réglages, pas de brief.
  const user = await db.user.findFirst({ select: { briefSize: true, radars: true } });
  if (!user) return { selected: 0, marked: 0 };

  const candidates = await db.story.findMany({
    where: {
      stage: { not: "MATURING" },
      importance: { gte: MIN_IMPORTANCE },
      score: { not: null },
      firstSeenAt: { gte: new Date(now.getTime() - TODAY_HOURS * HOUR_MS) },
    },
    select: { id: true, radar: true, score: true, topics: { select: { topicId: true }, take: 1 } },
  });
  const selected = selectBrief(
    candidates.map((story) => ({
      id: story.id,
      radar: story.radar,
      score: story.score ?? 0,
      touchesTopic: story.topics.length > 0,
    })),
    { size: user.briefSize, radars: user.radars },
  );
  const { count } = await db.story.updateMany({
    where: { id: { in: selected.map((story) => story.id) }, stage: "SCORED" },
    data: { stage: "IN_BRIEF" },
  });
  return { selected: selected.length, marked: count };
}
