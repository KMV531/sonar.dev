import "server-only";

import { PrismaNeon } from "@prisma/adapter-neon";

import { getEnv } from "@/env";
import { PrismaClient } from "@/generated/prisma/client";

// Un seul client par processus, gardé sur globalThis : en dev, Next recharge les modules
// à chaque modification, et chaque rechargement ouvrirait sinon une nouvelle connexion.
const globalForDb = globalThis as unknown as { db?: PrismaClient };

/** Le client Prisma, créé au premier appel (pas à l'import : voir src/env.ts). */
export function getDb(): PrismaClient {
  globalForDb.db ??= new PrismaClient({
    adapter: new PrismaNeon({ connectionString: getEnv().DATABASE_URL }),
  });
  return globalForDb.db;
}
