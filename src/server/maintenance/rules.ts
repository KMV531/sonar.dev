// La tâche de nuit (étape 5.4) : les compteurs du jour, puis la purge, d'après les durées
// de vie du diagramme 4. Fonctions pures, testées ; nightly.ts lit et écrit la base.

/** Les durées de vie du diagramme 4. Une histoire gardée, et ses articles, restent toujours. */
export const RETENTION = { itemDays: 30, storyDays: 90, feedbackDays: 90, alertDays: 90 } as const;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Minuit UTC du jour de `date` : les compteurs sont rangés par jour UTC. */
export function utcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function addDays(day: Date, days: number): Date {
  return new Date(day.getTime() + days * DAY_MS);
}

/**
 * Les jours à compter, du plus ancien au plus récent. Hier, toujours. Les jours sans
 * compteur avant lui, depuis le premier article ou depuis le dernier jour déjà compté, mais
 * jamais plus loin que la durée de vie des articles : un jour déjà purgé compterait faux.
 * Un jour déjà compté ne l'est pas deux fois, pour la même raison.
 */
export function daysToCount({ now, firstData, lastCounted }: { now: Date; firstData: Date | null; lastCounted: Date | null }): Date[] {
  const yesterday = addDays(utcDay(now), -1);
  if (!firstData) return [];
  const starts = [utcDay(firstData), addDays(utcDay(now), -RETENTION.itemDays)];
  if (lastCounted) starts.push(addDays(utcDay(lastCounted), 1));
  let day = new Date(Math.max(...starts.map((start) => start.getTime())));
  if (day > yesterday) day = yesterday;
  const days: Date[] = [];
  for (; day <= yesterday; day = addDays(day, 1)) days.push(day);
  return days;
}

/** Au-delà de ces dates, la purge efface. */
export function purgeCutoffs(now: Date) {
  return {
    items: addDays(now, -RETENTION.itemDays),
    stories: addDays(now, -RETENTION.storyDays),
    feedback: addDays(now, -RETENTION.feedbackDays),
    alerts: addDays(now, -RETENTION.alertDays),
  };
}
