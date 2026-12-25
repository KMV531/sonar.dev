import { esbuildPlugin } from "@trigger.dev/build/extensions";
import { prismaExtension } from "@trigger.dev/build/extensions/prisma";
import { defineConfig } from "@trigger.dev/sdk";

// Le code de src/server commence par import "server-only". Hors de Next, ce paquet lève
// une erreur (il protège le navigateur du code serveur). Les tâches tournent sur un
// serveur : on le remplace par un module vide dans le bundle de Trigger.dev.
const serverOnlyIsFine = esbuildPlugin({
  name: "server-only-is-fine",
  setup(build) {
    build.onResolve({ filter: /^server-only$/ }, () => ({
      path: "server-only",
      namespace: "server-only-is-fine",
    }));
    build.onLoad({ filter: /.*/, namespace: "server-only-is-fine" }, () => ({
      contents: "",
      loader: "js",
    }));
  },
});

export default defineConfig({
  // Le projet sonar dans Trigger.dev (cet identifiant n'est pas un secret).
  project: "proj_gmajmglnpxwzonetusvl",
  // Node 26 (LTS), comme ta machine : la CLI indexe les tâches avec le Node local et
  // refuse un runtime d'une autre version. WebSocket intégré, dont l'adaptateur Neon a besoin.
  runtime: "node-26",
  dirs: ["./src/trigger"],
  // Le temps de calcul est facturé sur le crédit gratuit : 5 minutes au plus par défaut.
  maxDuration: 300,
  retries: {
    enabledInDev: false,
    default: {
      maxAttempts: 3,
      minTimeoutInMs: 1_000,
      maxTimeoutInMs: 10_000,
      factor: 2,
      randomize: true,
    },
  },
  build: {
    extensions: [
      // Prisma 7 : le client est généré par `prisma generate` (postinstall) dans
      // src/generated/prisma ; l'extension laisse juste @prisma/client hors du bundle.
      prismaExtension({ mode: "modern" }),
      serverOnlyIsFine,
    ],
  },
});
