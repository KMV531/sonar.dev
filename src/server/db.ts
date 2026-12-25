import "server-only";

import { PrismaNeon } from "@prisma/adapter-neon";

import { env } from "@/env";
import { PrismaClient } from "@/generated/prisma/client";

// En dev, Next recharge les modules à chaque modification : on garde un seul client
// sur globalThis pour ne pas ouvrir une nouvelle connexion à chaque fois.
const globalForDb = globalThis as unknown as { db?: PrismaClient };

function createClient() {
  const adapter = new PrismaNeon({ connectionString: env.DATABASE_URL });
  return new PrismaClient({ adapter });
}

export const db = globalForDb.db ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForDb.db = db;
}
