import { Inngest } from "inngest";

// Le client Inngest de sonar. Les fonctions de fond (src/inngest/*) tournent sur Vercel,
// dans la route /api/inngest : Inngest Cloud les appelle à l'heure dite.
//
// Avec `next dev`, l'app parle à l'Inngest Dev Server local (`npm run inngest:dev`), sans
// clé. Partout ailleurs, Inngest Cloud, avec INNGEST_SIGNING_KEY que l'intégration
// Vercel ajoute toute seule.
export const inngest = new Inngest({
  id: "sonar",
  isDev: process.env.NODE_ENV === "development",
});
