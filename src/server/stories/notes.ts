import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";
import { chatJson, GroqResponseError, type GroqUsage, MODELS } from "@/server/ai/groq";
import { NOTES_BATCH_SIZE, notesPrompt } from "@/server/ai/prompts/score";
import { notesSchema, toStoryNote } from "@/server/ai/schemas";
import { noteExamples } from "@/server/feedback/feedback";
import { isPrereleaseTitle, releaseLevel } from "@/server/ranking/score";

import { ACTIVE_DAYS, rescoreWeek } from "./rank";

// La note de l'IA (diagramme 2, étape 2.1). Le quota gratuit de Groq ne permet pas un
// appel à chaque passage : un lot part quand 10 histoires attendent, ou quand la dernière
// note date de plus de 2 h. Les meilleures d'abord, pour que le brief se remplisse vite.

export const NOTES_EVERY_HOURS = 2;
const HOUR_MS = 60 * 60 * 1000;

export type NotesSummary = {
  status: "idle" | "noted" | "set-aside";
  /** Histoires qui attendaient leur note au début. */
  pending: number;
  noted: number;
  usage?: GroqUsage;
};

/** Faut-il envoyer un lot maintenant ? */
export function notesAreDue(pending: number, lastScoredAt: Date | null, now: Date): boolean {
  if (pending === 0) return false;
  if (pending >= NOTES_BATCH_SIZE || !lastScoredAt) return true;
  return now.getTime() - lastScoredAt.getTime() >= NOTES_EVERY_HOURS * HOUR_MS;
}

type Options = { apiKey: string; now: Date; fetch?: typeof fetch };

/**
 * Note le prochain lot, s'il est temps. Une réponse illisible est redemandée une fois,
 * puis le lot est mis de côté (diagramme 5) : il ne coûtera plus de quota. Un 429 remonte
 * tel quel (GroqRateLimitError) : à l'appelant de réessayer plus tard.
 */
export async function noteNextBatch(db: PrismaClient, { apiKey, now, fetch }: Options): Promise<NotesSummary> {
  const waiting = {
    stage: { not: "MATURING" as const },
    scoredAt: null,
    firstSeenAt: { gte: new Date(now.getTime() - ACTIVE_DAYS * 24 * HOUR_MS) },
  };
  const [pending, last] = await Promise.all([
    db.story.count({ where: waiting }),
    db.story.aggregate({ _max: { scoredAt: true } }),
  ]);
  if (!notesAreDue(pending, last._max.scoredAt, now)) return { status: "idle", pending, noted: 0 };

  const [batch, topics, examples] = await Promise.all([
    db.story.findMany({
      where: waiting,
      orderBy: { score: { sort: "desc", nulls: "last" } },
      take: NOTES_BATCH_SIZE,
      select: {
        id: true,
        title: true,
        items: { select: { excerpt: true, source: { select: { name: true, trust: true } } } },
      },
    }),
    db.topic.findMany({ select: { name: true }, orderBy: { name: "asc" } }),
    noteExamples(db),
  ]);

  // Des clés courtes (h1, h2…) plutôt que les identifiants : moins de tokens.
  const keys = new Map(batch.map((story, index) => [`h${index + 1}`, story.id]));
  const prompt = notesPrompt(
    batch.map((story, index) => {
      const items = [...story.items].sort((a, b) => b.source.trust - a.source.trust);
      return {
        key: `h${index + 1}`,
        title: story.title,
        excerpt: items.find((item) => item.excerpt && !/^https?:\/\//.test(item.excerpt))?.excerpt ?? null,
        source: [...new Set(items.map((item) => item.source.name))].join(", "),
      };
    }),
    topics.map((topic) => topic.name),
    examples,
  );

  // Raisonnement « medium » : mesuré le 30 décembre, il note plus juste que « low » (moins
  // de 3 donnés trop vite), pour deux à trois fois plus de tokens de réponse.
  const ask = () =>
    chatJson({
      apiKey,
      model: MODELS.notes,
      ...prompt,
      schema: notesSchema,
      schemaName: "notes",
      reasoningEffort: "medium",
      // De la marge pour le raisonnement : une réponse coupée perd les dernières notes.
      maxTokens: 6000,
      fetch,
    });
  let answer: Awaited<ReturnType<typeof ask>>;
  try {
    answer = await ask().catch((error: unknown) => {
      if (error instanceof GroqResponseError) return ask();
      throw error;
    });
  } catch (error) {
    if (!(error instanceof GroqResponseError)) throw error;
    await db.story.updateMany({ where: { id: { in: batch.map((story) => story.id) } }, data: { scoredAt: now } });
    return { status: "set-aside", pending, noted: 0 };
  }

  // Une histoire oubliée par le modèle reste en attente : elle repartira au prochain lot.
  const titles = new Map(batch.map((story) => [story.id, story.title]));
  const notes = answer.data.notes.flatMap((note) => {
    const id = keys.get(note.id);
    if (!id) return [];
    const mapped = toStoryNote(note);
    // « Majeure » seulement si le premier numéro change, et jamais pour une préversion
    // (« Node.js 27.0.0-alpha.0 ») : le titre le dit mieux que l'IA. Une majeure déclenche
    // une alerte (étape 4.2).
    const title = titles.get(id) ?? "";
    const level = releaseLevel(title);
    if (mapped.type === "MAJOR_RELEASE" && (level === "minor" || level === "patch" || isPrereleaseTitle(title))) {
      mapped.type = "RELEASE";
    }
    return [{ id, ...mapped }];
  });
  await db.$transaction(
    notes.map(({ id, ...note }) => db.story.update({ where: { id }, data: { ...note, scoredAt: now } })),
  );
  // La note change l'importance, donc le score, et parfois le radar.
  await rescoreWeek(db, now);
  return { status: "noted", pending, noted: notes.length, usage: answer.usage };
}
