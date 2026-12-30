import { RetryAfterError } from "inngest";

import { getAppEnv } from "@/env";
import { GroqRateLimitError } from "@/server/ai/groq";
import { getDb } from "@/server/db";
import { noteNextBatch } from "@/server/stories/notes";
import { rankItems } from "@/server/stories/rank";

import { inngest } from "./client";

/** Au-delà, on n'attend pas : le passage suivant, 30 min plus tard, réessaiera. */
const MAX_WAIT_SECONDS = 60;

// Après chaque collecte : les nouveaux articles rejoignent leur histoire, les histoires de
// la semaine sont recalculées, puis un lot part chez Groq s'il est temps (diagramme 5).
// Lancée par collect-sources, ou à la main depuis Inngest (bouton « Invoke »).
export const rankItemsFunction = inngest.createFunction(
  {
    id: "rank-items",
    name: "Tri des histoires",
    // Une étape à la fois : deux tris en même temps rangeraient deux fois les mêmes articles.
    concurrency: 1,
    retries: 2,
    timeouts: { finish: "3m" },
  },
  async ({ step, logger }) => {
    const ranking = await step.run("rank", () => rankItems(getDb(), new Date()));
    logger.info("Tri terminé", ranking);

    const notes = await step.run("notes", async () => {
      try {
        return await noteNextBatch(getDb(), { apiKey: getAppEnv().GROQ_API_KEY, now: new Date() });
      } catch (error) {
        if (!(error instanceof GroqRateLimitError)) throw error;
        // Quota de la minute : on attend et on réessaie. Quota du jour : on laisse tomber.
        if (error.retryAfterSeconds <= MAX_WAIT_SECONDS) throw new RetryAfterError(error.message, `${error.retryAfterSeconds}s`);
        logger.warn(error.message);
        return { status: "quota" as const, pending: null, noted: 0 };
      }
    });
    logger.info("Notes de l'IA", notes);
    return { ranking, notes };
  },
);
