import type { NextConfig } from "next";

// Vérifie les variables d'environnement : sans elles, ni dev, ni build, ni start.
import { getAppEnv } from "./src/env";

getAppEnv();

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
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
