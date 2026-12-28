import { serve } from "inngest/next";

import { inngest } from "@/inngest/client";
import { collectSourcesFunction } from "@/inngest/collect-sources";

// La porte d'entrée d'Inngest : il y lit la liste des fonctions (GET, PUT) et les lance
// (POST). Chaque appel est signé avec INNGEST_SIGNING_KEY, le SDK refuse les autres.
// Le proxy laisse passer /api : pas de cookie de session ici.

// Une collecte dure une dizaine de secondes : une minute laisse de la marge.
export const maxDuration = 60;

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [collectSourcesFunction],
});
