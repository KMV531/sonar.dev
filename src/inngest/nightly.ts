import { getDb } from "@/server/db";
import { purge, writeDailyStats } from "@/server/maintenance/nightly";

import { inngest } from "./client";

// Planifiée sur le déploiement de production seulement, comme la collecte. À 3 h 15 UTC
// (4 h 15 à Paris l'hiver) : la nuit, et loin des passages de :00 et :30.
const schedule = process.env.VERCEL_ENV === "production" ? [{ cron: "TZ=UTC 15 3 * * *" }] : [];

// La tâche de nuit (diagramme 5, étape 5.4) : les compteurs d'hier dans DailyStat, puis la
// purge de ce qui a expiré (diagramme 4), pour que Neon reste loin de son 1 Go gratuit.
// Lancée aussi à la main depuis Inngest (bouton « Invoke »).
export const nightlyFunction = inngest.createFunction(
  {
    id: "nightly",
    name: "Tâche de nuit",
    triggers: schedule,
    singleton: { mode: "skip" },
    retries: 2,
    timeouts: { finish: "5m" },
  },
  async ({ event, step, logger }) => {
    // L'heure prévue : la même à chaque nouvel essai.
    const now = new Date(event.ts ?? Date.now());
    const stats = await step.run("stats", () => writeDailyStats(getDb(), now));
    logger.info("Compteurs du jour", stats);
    const purged = await step.run("purge", () => purge(getDb(), now));
    logger.info("Purge", purged);
    return { stats, purged };
  },
);
