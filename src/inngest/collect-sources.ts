import { getAppEnv } from "@/env";
import { collectSources } from "@/server/collection/run";
import { getDb } from "@/server/db";

import { inngest } from "./client";

// Planifiée sur le déploiement de production seulement. En local et sur les aperçus
// Vercel, elle écrirait dans la même base : on la lance à la main (bouton « Invoke »).
const schedule = process.env.VERCEL_ENV === "production" ? [{ cron: "TZ=UTC */30 * * * *" }] : [];

// Toutes les 30 minutes : les nouveautés des trois radars (diagramme 5).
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
    timeouts: { finish: "3m" },
  },
  async ({ event, logger }) => {
    const reports = await collectSources({
      db: getDb(),
      githubToken: getAppEnv().GITHUB_TOKEN,
      // L'heure prévue du passage : la même à chaque nouvel essai.
      now: new Date(event.ts ?? Date.now()),
    });

    const errors = reports.filter((r) => r.status === "error");
    const summary = {
      sources: reports.length,
      unchanged: reports.filter((r) => r.status === "not-modified").length,
      errors: errors.length,
      fetched: reports.reduce((sum, r) => sum + r.fetched, 0),
      inserted: reports.reduce((sum, r) => sum + r.inserted, 0),
      pointsUpdated: reports.reduce((sum, r) => sum + r.pointsUpdated, 0),
    };
    for (const report of errors) logger.warn(`${report.name} : ${report.error}`);
    logger.info("Collecte terminée", summary);
    return { ...summary, reports };
  },
);
