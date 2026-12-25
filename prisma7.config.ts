// La CLI de Prisma ne lit pas .env toute seule : dotenv s'en charge.
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Les migrations passent par l'URL directe de Neon : le pooler ne les supporte pas.
    // `prisma generate` n'en a pas besoin, d'où process.env plutôt que env().
    url: process.env.DIRECT_URL,
  },
});
