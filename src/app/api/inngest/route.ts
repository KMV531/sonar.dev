import { serve } from "inngest/next";

import { inngest } from "@/inngest/client";
import { collectSourcesFunction } from "@/inngest/collect-sources";
import { nightlyFunction } from "@/inngest/nightly";
import { rankItemsFunction } from "@/inngest/rank-items";
import { sendAlertsFunction } from "@/inngest/send-alerts";
import { writeCardsFunction } from "@/inngest/write-cards";

// La porte d'entrée d'Inngest : il y lit la liste des fonctions (GET, PUT) et les lance
// (POST). Chaque appel est signé avec INNGEST_SIGNING_KEY, le SDK refuse les autres.
// Le proxy laisse passer /api : pas de cookie de session ici.

// Le plafond de Vercel Hobby. Une collecte dure moins d'une minute, mais une source lente,
// comme les recherches HN faites un terme après l'autre, ne doit pas faire couper le
// passage. Le temps passé à attendre le réseau ne compte pas dans le CPU actif.
export const maxDuration = 300;

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [collectSourcesFunction, rankItemsFunction, writeCardsFunction, sendAlertsFunction, nightlyFunction],
});
