// Tes visites, pour la vue « Depuis ta dernière visite » (diagramme 2). Fonctions pures.
//
// Une visite, c'est une suite de passages sur le brief sans pause de 2 h. Quand tu reviens
// après une pause, ton dernier passage devient le début de la vue « Depuis » : elle montre
// ce qui est arrivé depuis, et le reste jusqu'à la visite suivante.

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Une pause plus longue, et la visite suivante commence. */
export const VISIT_GAP_HOURS = 2;
/** Le dernier passage n'est réécrit qu'au plus toutes les 5 minutes. */
const SEEN_EVERY_MINUTES = 5;
/** L'onglet n'apparaît qu'après plus d'un jour d'absence : avant, « Aujourd'hui » suffit. */
export const CATCH_UP_MIN_HOURS = 24;
/** Et il s'ouvre de lui-même après 3 jours. */
export const CATCH_UP_DEFAULT_DAYS = 3;

export type VisitState = { lastSeenAt: Date | null; previousVisitAt: Date | null };

/** Ce qu'il faut écrire après un passage, ou null si rien ne change. */
export function nextVisit(state: VisitState, now: Date): { lastSeenAt: Date; previousVisitAt?: Date } | null {
  if (!state.lastSeenAt) return { lastSeenAt: now };
  const elapsed = now.getTime() - state.lastSeenAt.getTime();
  if (elapsed >= VISIT_GAP_HOURS * HOUR_MS) return { lastSeenAt: now, previousVisitAt: state.lastSeenAt };
  if (elapsed >= SEEN_EVERY_MINUTES * MINUTE_MS) return { lastSeenAt: now };
  return null;
}

/**
 * Le début de la vue « Depuis », au moment où la page s'affiche. Le passage en cours n'est
 * enregistré qu'ensuite (depuis le navigateur) : après une pause, c'est donc le dernier
 * passage, sinon la fin de la visite précédente. Null au tout premier passage.
 */
export function catchUpStart(state: VisitState, now: Date): Date | null {
  if (state.lastSeenAt && now.getTime() - state.lastSeenAt.getTime() >= VISIT_GAP_HOURS * HOUR_MS) return state.lastSeenAt;
  return state.previousVisitAt;
}

/** L'onglet « Depuis » : visible après plus d'un jour d'absence, ouvert de lui-même après 3. */
export function catchUpTab(start: Date | null, now: Date): { visible: boolean; isDefault: boolean; days: number } {
  if (!start) return { visible: false, isDefault: false, days: 0 };
  const elapsed = now.getTime() - start.getTime();
  return {
    visible: elapsed > CATCH_UP_MIN_HOURS * HOUR_MS,
    isDefault: elapsed >= CATCH_UP_DEFAULT_DAYS * DAY_MS,
    days: Math.max(1, Math.floor(elapsed / DAY_MS)),
  };
}
