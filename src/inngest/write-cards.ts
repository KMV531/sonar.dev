import { getAppEnv } from "@/env";
import { getDb } from "@/server/db";
import { writeNextCards } from "@/server/stories/cards";

import { inngest } from "./client";
import { withGroqQuota } from "./groq-quota";

// Les cartes des histoires retenues dans le brief (diagramme 5). Lancée par rank-items
// après la note, ou à la main depuis Inngest (bouton « Invoke »).
export const writeCardsFunction = inngest.createFunction(
  {
    id: "write-cards",
    name: "Cartes du brief",
    // Une étape à la fois : deux appels en même temps écriraient deux fois les mêmes cartes.
    concurrency: 1,
    retries: 2,
    timeouts: { finish: "2m" },
  },
  async ({ step, logger }) => {
    const cards = await step.run("cards", () =>
      withGroqQuota(
        () => writeNextCards(getDb(), { apiKey: getAppEnv().GROQ_API_KEY, now: new Date() }),
        (message) => logger.warn(message),
      ),
    );
    logger.info("Cartes", cards);
    return cards;
  },
);
