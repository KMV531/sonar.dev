import { getAppEnv } from "@/env";
import { collectSources } from "@/server/collection/run";
import { getDb } from "@/server/db";

import { inngest } from "./client";
import { rankItemsFunction } from "./rank-items";

// Planifiée sur le déploiement de production seulement. En local et sur les aperçus
// Vercel, elle écrirait dans la même base : on la lance à la main (bouton « Invoke »).
const schedule = process.env.VERCEL_ENV === "production" ? [{ cron: "TZ=UTC */30 * * * *" }] : [];

// Toutes les 30 minutes : les nouveautés des trois radars et des sources dédiées à tes
// sujets (diagramme 5). Une source nouvelle est lue sur 7 jours : c'est le rattrapage.
export const collectSourcesFunction = inngest.createFunction(
  {
    id: "collect-sources",
    name: "Collecte des sources",
    triggers: schedule,
    // Un seul passage à la fois : si l'un traîne, le suivant est sauté au lieu de doubler
    // le travail.
    singleton: { mode: "skip" },
    // Une source en panne ne fait pas échouer le passage : run.ts la note et continue.
    // Un échec ici vient de Neon, deux nouveaux essais suffisent.
    retries: 2,
    // La collecte, puis l'attente du tri (qui attend lui-même les cartes et les alertes).
    timeouts: { finish: "9m" },
  },
  async ({ event, step, logger }) => {
    // Dans une étape : quand rank-items aura fini, Inngest relancera cette fonction, et la
    // collecte ne doit pas être refaite.
    const summary = await step.run("collect", async () => {
      const reports = await collectSources({
        db: getDb(),
        githubToken: getAppEnv().GITHUB_TOKEN,
        // L'heure prévue du passage : la même à chaque nouvel essai.
        now: new Date(event.ts ?? Date.now()),
      });
      const errors = reports.filter((r) => r.status === "error");
      for (const report of errors) logger.warn(`${report.name} : ${report.error}`);
      return {
        sources: reports.length,
        unchanged: reports.filter((r) => r.status === "not-modified").length,
        errors: errors.length,
        fetched: reports.reduce((sum, r) => sum + r.fetched, 0),
        noise: reports.reduce((sum, r) => sum + r.noise, 0),
        inserted: reports.reduce((sum, r) => sum + r.inserted, 0),
        pointsUpdated: reports.reduce((sum, r) => sum + r.pointsUpdated, 0),
        reports,
      };
    });
    logger.info("Collecte terminée", { ...summary, reports: undefined });

    // Puis le tri. Lancé par Inngest lui-même : pas besoin de clé d'événement. S'il
    // échoue, la collecte reste réussie, et le passage suivant rangera ce qui attend.
    try {
      const ranking = await step.invoke("rank-items", { function: rankItemsFunction, data: {}, timeout: "7m" });
      return { ...summary, ranking };
    } catch (error) {
      logger.warn(`Tri en échec : ${error instanceof Error ? error.message : String(error)}`);
      return { ...summary, ranking: null };
    }
  },
);
