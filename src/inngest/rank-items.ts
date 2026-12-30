import { getDb } from "@/server/db";
import { rankItems } from "@/server/stories/rank";

import { inngest } from "./client";

// Après chaque collecte : les nouveaux articles rejoignent leur histoire, puis les
// histoires de la semaine sont recalculées (diagramme 5). Lancée par collect-sources, ou à
// la main depuis Inngest (bouton « Invoke »).
export const rankItemsFunction = inngest.createFunction(
  {
    id: "rank-items",
    name: "Tri des histoires",
    // Une étape à la fois : deux tris en même temps rangeraient deux fois les mêmes articles.
    concurrency: 1,
    retries: 2,
    timeouts: { finish: "3m" },
  },
  async ({ logger }) => {
    const summary = await rankItems(getDb(), new Date());
    logger.info("Tri terminé", summary);
    return summary;
  },
);
