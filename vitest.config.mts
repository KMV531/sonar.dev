import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  // Vite 8 lit les alias de tsconfig.json (@/…) sans plugin.
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["./vitest.setup.ts"],
    // Valeurs factices : src/env.ts les vérifie dès son import. Aucun test ne touche à Neon.
    env: {
      DATABASE_URL: "postgresql://test:test@localhost:5432/sonar_test",
    },
  },
});
