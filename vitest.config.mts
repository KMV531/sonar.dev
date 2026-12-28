import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Deux modes :
// - `npm test` : les tests unitaires, sans réseau ;
// - `npm run sources:check` (mode « live ») : interroge pour de vrai les sources des radars.
export default defineConfig(({ mode }) => {
  const live = mode === "live";
  return {
    plugins: [react()],
    // Vite 8 lit les alias de tsconfig.json (@/…) sans plugin.
    resolve: { tsconfigPaths: true },
    test: {
      environment: "jsdom",
      include: live ? ["src/**/*.live.test.ts"] : ["src/**/*.test.{ts,tsx}"],
      exclude: live ? [] : ["**/*.live.test.ts", "**/node_modules/**"],
      setupFiles: ["./vitest.setup.ts"],
      testTimeout: live ? 30_000 : 5_000,
    },
  };
});
