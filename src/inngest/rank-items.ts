import { getAppEnv } from "@/env";
import { getDb } from "@/server/db";
import { markTodaysBrief } from "@/server/stories/brief";
import { noteNextBatch } from "@/server/stories/notes";
import { rankItems } from "@/server/stories/rank";

import { inngest } from "./client";
import { withGroqQuota } from "./groq-quota";
import { sendAlertsFunction } from "./send-alerts";
import { writeCardsFunction } from "./write-cards";

// Après chaque collecte (diagramme 5) : les nouveaux articles rejoignent leur histoire, la
// semaine est recalculée, un lot part chez Groq s'il est temps, le brief du jour est
// marqué, write-cards écrit les cartes qui manquent, puis send-alerts prévient tes
// appareils. Lancée par collect-sources, ou à la main depuis Inngest (bouton « Invoke »).
export const rankItemsFunction = inngest.createFunction(
  {
    id: "rank-items",
    name: "Tri des histoires",
    // Une étape à la fois : deux tris en même temps rangeraient deux fois les mêmes articles.
    concurrency: 1,
    retries: 2,
    // Le tri, la note, puis l'attente des cartes et des alertes.
    timeouts: { finish: "6m" },
  },
  async ({ step, logger }) => {
    const ranking = await step.run("rank", () => rankItems(getDb(), new Date()));
    logger.info("Tri terminé", ranking);

    const notes = await step.run("notes", () =>
      withGroqQuota(
        () => noteNextBatch(getDb(), { apiKey: getAppEnv().GROQ_API_KEY, now: new Date() }),
        (message) => logger.warn(message),
      ),
    );
    logger.info("Notes de l'IA", notes);

    const brief = await step.run("brief", () => markTodaysBrief(getDb(), new Date()));

    // Des cartes en échec ne font pas échouer le tri : le passage suivant les reprendra.
    let cards: unknown = null;
    try {
      cards = await step.invoke("write-cards", { function: writeCardsFunction, data: {}, timeout: "3m" });
    } catch (error) {
      logger.warn(`Cartes en échec : ${error instanceof Error ? error.message : String(error)}`);
    }

    // Même sans cartes, les alertes partent : le titre de la source remplace la carte.
    let alerts: unknown = null;
    try {
      alerts = await step.invoke("send-alerts", { function: sendAlertsFunction, data: {}, timeout: "2m" });
    } catch (error) {
      logger.warn(`Alertes en échec : ${error instanceof Error ? error.message : String(error)}`);
    }
    return { ranking, notes, brief, cards, alerts };
  },
);
