import "server-only";

import type { AlertSettings } from "@/features/settings/view";
import type { BriefSize, Radar } from "@/generated/prisma/enums";
import { getDb } from "@/server/db";
import { DEFAULT_TOPICS } from "@/server/topics/catalog";

// Ce que le premier lancement propose au départ : tes réglages actuels, ou ceux de départ.

export async function getOnboardingInitial(
  userId: string,
): Promise<{ radars: Radar[]; topics: string[]; briefSize: BriefSize; alerts: AlertSettings }> {
  const db = getDb();
  const [user, topics] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        radars: true,
        briefSize: true,
        onboardedAt: true,
        alertVulnerability: true,
        alertMajorRelease: true,
        alertBigNews: true,
        quietHours: true,
        criticalAtNight: true,
      },
    }),
    db.topic.findMany({ where: { userId }, select: { name: true }, orderBy: { name: "asc" } }),
  ]);
  // Un tout premier lancement part des sujets de départ ; ensuite, de tes sujets.
  const names = topics.length > 0 || user.onboardedAt ? topics.map((topic) => topic.name) : DEFAULT_TOPICS;
  const { alertVulnerability, alertMajorRelease, alertBigNews, quietHours, criticalAtNight } = user;
  return {
    radars: user.radars,
    topics: names,
    briefSize: user.briefSize,
    alerts: { alertVulnerability, alertMajorRelease, alertBigNews, quietHours, criticalAtNight },
  };
}
