import { RADARS, type StoryView } from "@/features/brief/view";
import type { Radar } from "@/generated/prisma/enums";
import { plural } from "@/lib/format";

// Le carnet (étape 5.2), comme l'écran « Carnet » de la maquette : ce que tu as gardé, mois
// par mois, avec tes notes, et son export en Markdown. Fonctions pures, testées.

export type NotebookEntry = {
  story: StoryView;
  keptAt: Date;
  note: string | null;
};

export type NotebookMonth = { key: string; name: string; countLabel: string; entries: NotebookEntry[] };

/** Une note tient en quelques lignes : c'est un pense-bête, pas un article. */
export const NOTE_MAX = 500;

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function parts(date: Date, timeZone: string) {
  const values = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return { year: values.year, month: values.month, day: values.day };
}

/** « Décembre 2026 », dans ton fuseau. */
export function monthName(date: Date, timeZone: string): string {
  return capitalize(new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone }).format(date));
}

/** « 20 déc. », comme la marge du carnet. */
export function dayLabel(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone }).format(date);
}

/** « depuis septembre », ou « depuis septembre 2025 » si ce n'est pas cette année. */
export function sinceLabel(oldest: Date, now: Date, timeZone: string): string {
  const sameYear = parts(oldest, timeZone).year === parts(now, timeZone).year;
  return `depuis ${new Intl.DateTimeFormat("fr-FR", { month: "long", ...(sameYear ? {} : { year: "numeric" }), timeZone }).format(oldest)}`;
}

/** Les plus récentes d'abord, rangées par mois de « Garder ». */
export function groupByMonth(entries: NotebookEntry[], timeZone: string): NotebookMonth[] {
  const months = new Map<string, NotebookEntry[]>();
  for (const entry of [...entries].sort((a, b) => b.keptAt.getTime() - a.keptAt.getTime())) {
    const { year, month } = parts(entry.keptAt, timeZone);
    const key = `${year}-${month}`;
    months.set(key, [...(months.get(key) ?? []), entry]);
  }
  return [...months].map(([key, list]) => ({
    key,
    name: monthName(list[0].keptAt, timeZone),
    countLabel: plural(list.length, "histoire gardée", "histoires gardées"),
    entries: list,
  }));
}

/** ?radar=web|mobile|ia, comme le brief. */
export function readNotebookRadar(value: string | string[] | undefined): Radar | null {
  const param = Array.isArray(value) ? value[0] : value;
  return RADARS.find((radar) => radar.param === param)?.id ?? null;
}

export function notebookHref(radar: Radar | null): string {
  const param = RADARS.find((r) => r.id === radar)?.param;
  return param ? `/carnet?radar=${param}` : "/carnet";
}

/** Une note propre : sans espaces en trop, coupée à NOTE_MAX ; vide, elle n'existe pas. */
export function cleanNote(value: string): string | null {
  const note = value
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, NOTE_MAX)
    .trim();
  return note || null;
}

// ─── L'export ────────────────────────────────────────────────────────

/** Les caractères qui feraient du Markdown d'un titre ou d'une note. */
const escapeMarkdown = (text: string) => text.replace(/([\\`*_[\]<>#|])/g, "\\$1");

function fullDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone }).format(date);
}

/** sonar-carnet-2026-12-31.md */
export function exportFileName(now: Date, timeZone: string): string {
  const { year, month, day } = parts(now, timeZone);
  return `sonar-carnet-${year}-${month}-${day}.md`;
}

/**
 * Le carnet en Markdown : un titre par mois, une section par histoire, avec ce qu'il faut
 * retenir, pourquoi ça compte, ta note et le lien de la source. Lisible tel quel, et dans
 * Obsidian, Notion ou un dépôt Git.
 */
export function toMarkdown(entries: NotebookEntry[], { now, timeZone }: { now: Date; timeZone: string }): string {
  const lines = [`# Ton carnet sonar`, ""];
  if (entries.length === 0) return [...lines, "Rien de gardé pour l\u2019instant.", ""].join("\n");
  lines.push(`Exporté le ${fullDate(now, timeZone)} : ${plural(entries.length, "histoire gardée", "histoires gardées")}.`, "");
  for (const month of groupByMonth(entries, timeZone)) {
    lines.push(`## ${month.name}`, "");
    for (const { story, keptAt, note } of month.entries) {
      const tags = [fullDate(keptAt, timeZone), story.radar.label, ...(story.topics.length > 0 ? [`Tes sujets : ${story.topics.join(", ")}`] : [])];
      lines.push(`### ${escapeMarkdown(story.title)}`, "", tags.map(escapeMarkdown).join(" · "), "");
      const learned = story.card?.passe ?? story.excerpt;
      if (learned) lines.push(escapeMarkdown(learned), "");
      if (story.card) lines.push(`**Pourquoi ça compte.** ${escapeMarkdown(story.card.pourquoi)}`, "");
      if (note) lines.push(...note.split("\n").map((line, index) => `> ${index === 0 ? "**Ta note :** " : ""}${escapeMarkdown(line)}`), "");
      if (story.url && story.url !== "#") lines.push(`[Lire l\u2019original](${story.url.replace(/\)/g, "%29").replace(/ /g, "%20")})`, "");
    }
  }
  return lines.join("\n");
}
