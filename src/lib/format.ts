// Les nombres et les dates en français, comme dans la maquette.

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const numbers = new Intl.NumberFormat("fr-FR");

/** « 1 234 », avec l'espace fine du français. */
export function formatCount(value: number): string {
  return numbers.format(value);
}

/** « à l'instant », « il y a 12 min », « il y a 3 h », « il y a 2 j ». */
export function timeAgo(date: Date, now: Date): string {
  const elapsed = Math.max(0, now.getTime() - date.getTime());
  if (elapsed < MINUTE_MS) return "à l\u2019instant";
  if (elapsed < HOUR_MS) return `il y a ${Math.floor(elapsed / MINUTE_MS)} min`;
  if (elapsed < DAY_MS) return `il y a ${Math.floor(elapsed / HOUR_MS)} h`;
  return `il y a ${Math.floor(elapsed / DAY_MS)} j`;
}

/** « 1 source », « 3 sources » : le nom accordé au nombre. */
export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${formatCount(count)} ${count > 1 ? pluralForm : singular}`;
}
