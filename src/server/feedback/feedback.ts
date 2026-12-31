import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";
import type { DismissReason } from "@/generated/prisma/enums";
import { TRUST_BY_KIND } from "@/server/sources";

import { adjustsTrust, NOTE_EXAMPLES, SIMPLER_EXAMPLES, trustOf, type Verdict, verdictOf } from "./rules";

// Les lectures et écritures de tes retours. La confiance d'une source est recalculée à
// partir de tous les retours qui la touchent, plutôt qu'augmentée pas à pas : « Annuler »
// la remet exactement comme avant, même contre un plafond.

/**
 * KEPT : dans le carnet. SEEN : retirée du carnet, avec sa note et sa date gardées pour
 * « Annuler ». DISMISSED : « Pas pour moi ». null : plus aucune trace.
 */
export type Feedback = { status: "KEPT" } | { status: "SEEN" } | { status: "DISMISSED"; reason: DismissReason | null } | null;

/** Enregistre ton retour sur une histoire (null : l'efface). Faux si l'histoire n'existe pas. */
export async function setFeedback(db: PrismaClient, userId: string, storyId: string, feedback: Feedback, now: Date): Promise<boolean> {
  const story = await db.story.findUnique({
    where: { id: storyId },
    select: { items: { select: { source: { select: { id: true, kind: true } } } } },
  });
  if (!story) return false;

  if (feedback === null) {
    await db.userStory.deleteMany({ where: { userId, storyId } });
  } else {
    const current = await db.userStory.findUnique({ where: { userId_storyId: { userId, storyId } }, select: { keptAt: true } });
    // keptAt n'est jamais effacé : gardée de nouveau, une histoire reprend sa date d'origine
    // et sa place dans le carnet. Seul KEPT la montre dans le carnet.
    const data =
      feedback.status === "KEPT"
        ? { status: "KEPT" as const, reason: null, keptAt: current?.keptAt ?? now }
        : { status: feedback.status, reason: feedback.status === "DISMISSED" ? feedback.reason : null };
    await db.userStory.upsert({
      where: { userId_storyId: { userId, storyId } },
      create: { userId, storyId, ...data },
      update: data,
    });
  }

  const sources = new Map(story.items.filter((item) => adjustsTrust(item.source.kind)).map((item) => [item.source.id, item.source.kind]));
  for (const [sourceId, kind] of sources) {
    const touching = { story: { items: { some: { sourceId } } } };
    const [kept, marketing] = await Promise.all([
      db.userStory.count({ where: { status: "KEPT", ...touching } }),
      db.userStory.count({ where: { status: "DISMISSED", reason: "MARKETING", ...touching } }),
    ]);
    await db.source.update({ where: { id: sourceId }, data: { trust: trustOf(TRUST_BY_KIND[kind], { kept, marketing }) } });
  }
  return true;
}

/** Tes derniers retours, du plus récent au plus ancien, pour l'IA qui note les histoires. */
export async function noteExamples(db: PrismaClient): Promise<{ title: string; verdict: Verdict }[]> {
  const rows = await db.userStory.findMany({
    where: { status: { in: ["KEPT", "DISMISSED"] } },
    orderBy: { updatedAt: "desc" },
    take: NOTE_EXAMPLES,
    select: { status: true, reason: true, story: { select: { title: true } } },
  });
  return rows.flatMap((row) => {
    const verdict = verdictOf(row.status, row.reason);
    return verdict ? [{ title: row.story.title, verdict }] : [];
  });
}

/** Les dernières histoires que tu as trouvées trop techniques, pour écrire plus simplement les proches. */
export async function tooTechnicalTitles(db: PrismaClient): Promise<string[]> {
  const rows = await db.userStory.findMany({
    where: { status: "DISMISSED", reason: "TOO_TECHNICAL" },
    orderBy: { updatedAt: "desc" },
    take: SIMPLER_EXAMPLES,
    select: { story: { select: { title: true } } },
  });
  return rows.map((row) => row.story.title);
}
