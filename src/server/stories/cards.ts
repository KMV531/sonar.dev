import "server-only";

import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { chatJson, GroqResponseError, type GroqUsage, MODELS } from "@/server/ai/groq";
import { CARDS_PER_CALL, cardsPrompt } from "@/server/ai/prompts/card";
import { cardsSchema, type StoryCard } from "@/server/ai/schemas";
import { tooTechnicalTitles } from "@/server/feedback/feedback";

// Les cartes du brief (diagramme 2, étape 2.2) : pour les histoires marquées IN_BRIEF qui
// n'en ont pas encore, les meilleures d'abord, quelques-unes par appel. Les centaines
// d'autres histoires n'ont jamais de texte généré : c'est ce qui tient le quota.

export type CardsSummary = {
  status: "idle" | "written" | "set-aside";
  /** Histoires du brief sans carte, au début. */
  pending: number;
  written: number;
  usage?: GroqUsage;
};

/** Une réponse de l'IA, nettoyée : sans espaces en trop, un contexte vide devient null. */
export function toStoryCard(card: { passe: string; pourquoi: string; contexte: string | null }): StoryCard | null {
  const passe = card.passe.trim();
  const pourquoi = card.pourquoi.trim();
  if (!passe || !pourquoi) return null;
  const contexte = card.contexte?.trim() || null;
  return { passe, pourquoi, contexte: contexte && contexte.toLowerCase() !== "null" ? contexte : null };
}

type Options = { apiKey: string; now: Date; fetch?: typeof fetch };

/**
 * Écrit le prochain paquet de cartes. Une réponse illisible est redemandée une fois, puis
 * le paquet est mis de côté : ses histoires s'affichent avec l'extrait de la source, sans
 * coûter plus de quota. Un 429 remonte tel quel (GroqRateLimitError).
 */
export async function writeNextCards(db: PrismaClient, { apiKey, now, fetch }: Options): Promise<CardsSummary> {
  const waiting = { stage: "IN_BRIEF" as const, card: { equals: Prisma.DbNull } };
  const [pending, batch] = await Promise.all([
    db.story.count({ where: waiting }),
    db.story.findMany({
      where: waiting,
      orderBy: { score: { sort: "desc", nulls: "last" } },
      take: CARDS_PER_CALL,
      select: {
        id: true,
        title: true,
        type: true,
        technos: true,
        items: { select: { excerpt: true, source: { select: { name: true, trust: true } } } },
      },
    }),
  ]);
  if (batch.length === 0) return { status: "idle", pending, written: 0 };

  const keys = new Map(batch.map((story, index) => [`h${index + 1}`, story.id]));
  const tooTechnical = await tooTechnicalTitles(db);
  const prompt = cardsPrompt(
    batch.map((story, index) => ({
      key: `h${index + 1}`,
      title: story.title,
      type: story.type,
      technos: story.technos,
      sources: [...story.items]
        .sort((a, b) => b.source.trust - a.source.trust)
        .map((item) => ({
          name: item.source.name,
          // Le texte d'un post HN est parfois une liste de liens : ce n'est pas un extrait.
          excerpt: item.excerpt && !/^https?:\/\//.test(item.excerpt) ? item.excerpt : null,
        })),
    })),
    tooTechnical,
  );

  const ask = () =>
    chatJson({
      apiKey,
      model: MODELS.writing,
      ...prompt,
      schema: cardsSchema,
      schemaName: "cartes",
      reasoningEffort: "medium",
      maxTokens: 4000,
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
    // Pas une carte valide : la page affichera l'extrait, et le paquet ne repartira pas.
    const setAside = { miseDeCote: now.toISOString() };
    await db.story.updateMany({ where: { id: { in: batch.map((story) => story.id) } }, data: { card: setAside } });
    return { status: "set-aside", pending, written: 0 };
  }

  // Une carte oubliée ou vide : l'histoire reste sans carte, elle repartira au prochain appel.
  const cards = answer.data.cartes.flatMap((card) => {
    const id = keys.get(card.id);
    const clean = toStoryCard(card);
    return id && clean ? [{ id, card: clean }] : [];
  });
  await db.$transaction(cards.map(({ id, card }) => db.story.update({ where: { id }, data: { card } })));
  return { status: "written", pending, written: cards.length, usage: answer.usage };
}
