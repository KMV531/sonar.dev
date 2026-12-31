import "server-only";

import { toStoryView } from "@/features/brief/view";
import { getDb } from "@/server/db";

import type { NotebookEntry } from "./view";

// Ton carnet : les histoires gardées, avec ta note, et le fuseau où ranger les mois.

export async function getNotebook(userId: string, now: Date): Promise<{ entries: NotebookEntry[]; timeZone: string }> {
  const db = getDb();
  const [user, rows] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { timeZone: true } }),
    db.userStory.findMany({
      where: { userId, status: "KEPT", keptAt: { not: null } },
      orderBy: { keptAt: "desc" },
      select: {
        keptAt: true,
        note: true,
        story: {
          select: {
            id: true,
            title: true,
            radar: true,
            type: true,
            firstSeenAt: true,
            card: true,
            topics: { select: { topic: { select: { name: true } } } },
            items: { select: { url: true, excerpt: true, points: true, source: { select: { name: true, type: true, trust: true } } } },
          },
        },
      },
    }),
  ]);
  return {
    // Le fuseau vient de ton navigateur, à l'activation des notifications (étape 4.2).
    timeZone: user.timeZone ?? "UTC",
    entries: rows.map((row) => ({
      story: toStoryView({ ...row.story, userStories: [{ status: "KEPT", reason: null }] }, now),
      keptAt: row.keptAt ?? now,
      note: row.note,
    })),
  };
}
