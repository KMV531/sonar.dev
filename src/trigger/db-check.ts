import { logger, task } from "@trigger.dev/sdk";

import { getDb } from "@/server/db";

// Vérifie que Trigger.dev lit Neon avec le même code que l'app (src/server/db.ts).
// Utile après un déploiement : lance-la depuis le tableau de bord, bouton « Test ».
export const dbCheck = task({
  id: "db-check",
  maxDuration: 60,
  run: async () => {
    const db = getDb();
    const [users, topics, stories] = await Promise.all([
      db.user.count(),
      db.topic.count(),
      db.story.count(),
    ]);
    const [{ version }] = await db.$queryRaw<{ version: string }[]>`select version()`;
    const result = {
      users,
      topics,
      stories,
      postgres: version.split(" ").slice(0, 2).join(" "),
      node: process.version,
    };
    logger.info("Neon répond", result);
    return result;
  },
});
