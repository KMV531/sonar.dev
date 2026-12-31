import type { NextConfig } from "next";

// Vérifie les variables d'environnement : sans elles, ni dev, ni build, ni start.
import { getAppEnv } from "./src/env";

getAppEnv();

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Les en-têtes de sécurité du guide PWA de Next 16. Le service worker (étape 4.2) aura
  // en plus son Service-Worker-Allowed, ajouté par Next lui-même.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
