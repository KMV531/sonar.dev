"use server";

import { getDb } from "@/server/db";
import { verifySession } from "@/server/session";

import { nextVisit } from "./visit";

// Les server actions du brief. Celle-ci note ton passage, pour la vue « Depuis ta dernière
// visite ». Lancée depuis le navigateur, après l'affichage : la page a déjà choisi sa vue
// avec l'état d'avant (visit.ts, catchUpStart).

export async function recordVisitAction(): Promise<void> {
  const user = await verifySession();
  if (!user) return;
  const db = getDb();
  const state = await db.user.findUnique({ where: { id: user.id }, select: { lastSeenAt: true, previousVisitAt: true } });
  if (!state) return;
  const next = nextVisit(state, new Date());
  if (next) await db.user.update({ where: { id: user.id }, data: next });
}
