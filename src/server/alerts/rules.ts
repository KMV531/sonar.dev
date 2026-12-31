import type { AlertType, Depth, Novelty, Radar, SourceKind, StoryType } from "@/generated/prisma/enums";
import { readStoryCard } from "@/server/ai/schemas";
import { isPrereleaseTitle } from "@/server/ranking/score";

// Les alertes (étapes 4.2 et 4.3) : une notification quand une faille ou une version majeure
// touche un de tes sujets, et, si tu l'actives, une grosse annonce de tes radars. Une seule
// par histoire. Fonctions pures, testées ; send.ts lit la base et envoie. Mesuré sur les 14
// jours avant l'étape : quelques alertes par mois pour tes sujets, une ou deux grosses
// annonces par semaine. Le reste attend le brief.

/** Une histoire n'alerte que dans ses 24 premières heures : après, c'est le brief. */
export const ALERT_WINDOW_HOURS = 24;
/** Rien entre 22 h et 8 h, chez toi. Ce qui attend part au premier passage après 8 h. */
export const QUIET_HOURS = { start: 22, end: 8 } as const;
/** Au-delà, une seule notification les regroupe : pas de rafale au réveil. */
export const MAX_SEPARATE_ALERTS = 3;
const BODY_MAX = 180;
const HOUR_MS = 60 * 60 * 1000;

/**
 * Une grosse annonce : notée 3 sur 3 par l'IA, nouvelle, pas du marketing, d'un type
 * d'annonce, et reprise ailleurs (deux sources, ou 300 points sur HN). La note seule ne
 * suffit pas : 66 histoires notées 3 en 14 jours, presque toutes des avis de sécurité.
 * Avec ces règles : 3 en 14 jours (Marlin-4B, Android post-quantique, une loi californienne).
 */
export const BIG_NEWS_TYPES = ["NEW_MODEL", "ANNOUNCEMENT", "MAJOR_RELEASE", "POLICY"] as const satisfies readonly StoryType[];
const BIG_NEWS_MIN_SOURCES = 2;
const BIG_NEWS_MIN_POINTS = 300;
const RADAR_LABELS: Record<Radar, string> = { WEB: "Web", MOBILE: "Mobile", AI: "IA" };

export type AlertSettings = {
  alertVulnerability: boolean;
  alertMajorRelease: boolean;
  alertBigNews: boolean;
  quietHours: boolean;
  criticalAtNight: boolean;
  timeZone: string | null;
  /** Tes radars : une grosse annonce n'arrive que d'eux. */
  radars: Radar[];
};

export type AlertCandidate = {
  id: string;
  title: string;
  type: StoryType | null;
  firstSeenAt: Date;
  card: unknown;
  radar: Radar;
  /** La note de l'IA : vide tant qu'elle n'est pas passée. */
  importance: number | null;
  novelty: Novelty | null;
  depth: Depth | null;
  sourcesCount: number;
  /** Tes sujets qu'elle touche. */
  topics: { id: string; name: string }[];
  items: { excerpt: string | null; sourceKind: SourceKind; points: number | null }[];
};

/** Ce que le service worker affiche. `tag` remplace une notification de la même histoire. */
export type PushMessage = { title: string; body: string; url: string; tag: string; urgent: boolean };

export type PlannedAlert = { storyId: string; type: AlertType; critical: boolean; topicIds: string[]; message: PushMessage };

/** Une alerte de version majeure envoyée récemment, et ses sujets. */
export type RecentAlert = { type: AlertType; topicIds: string[] };

export type AlertPlan = {
  send: PlannedAlert[];
  /** Retenues par les heures calmes : elles repartiront au passage suivant. */
  waiting: number;
  /** La même version majeure, déjà annoncée par une autre histoire (dépôt, puis blog). */
  repeats: number;
};

export function isBigNews(story: AlertCandidate, radars: readonly Radar[]): boolean {
  if (story.importance !== 3 || story.novelty !== "NEW" || story.depth === "MARKETING") return false;
  if (!(BIG_NEWS_TYPES as readonly (StoryType | null)[]).includes(story.type) || isPrereleaseTitle(story.title)) return false;
  if (!radars.includes(story.radar)) return false;
  const points = Math.max(0, ...story.items.map((item) => item.points ?? 0));
  return story.sourcesCount >= BIG_NEWS_MIN_SOURCES || points >= BIG_NEWS_MIN_POINTS;
}

/**
 * Le type d'alerte d'une histoire, ou null. Pour une faille ou une version majeure, il faut
 * un de tes sujets, et une source officielle derrière : ni un article de recherche que l'IA
 * a lu comme une faille, ni une discussion sur Hacker News. Jamais pour une préversion.
 * Sinon, une grosse annonce de tes radars, si tu l'as activée.
 */
export function alertTypeOf(story: AlertCandidate, settings: AlertSettings): AlertType | null {
  if (story.topics.length > 0 && story.items.some((item) => item.sourceKind === "OFFICIAL")) {
    if (story.type === "VULNERABILITY" && settings.alertVulnerability) return "VULNERABILITY";
    if (story.type === "MAJOR_RELEASE" && settings.alertMajorRelease && !isPrereleaseTitle(story.title)) return "MAJOR_RELEASE";
  }
  return settings.alertBigNews && isBigNews(story, settings.radars) ? "BIG_NEWS" : null;
}

/** OSV écrit « Gravité critique », l'avis GitHub « Gravité critical » (osv.ts, github.ts). */
export function isCritical(items: AlertCandidate["items"]): boolean {
  return items.some((item) => /\bgravité (?:critique|critical)\b/i.test(item.excerpt ?? ""));
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** L'heure chez toi, de 0 à 23. Sans fuseau connu, celle de Greenwich. */
export function localHour(now: Date, timeZone: string | null): number {
  const zone = timeZone && isValidTimeZone(timeZone) ? timeZone : "UTC";
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: zone }).format(now));
}

export function isQuietTime(now: Date, timeZone: string | null): boolean {
  const hour = localHour(now, timeZone);
  return hour >= QUIET_HOURS.start || hour < QUIET_HOURS.end;
}

/** La nuit, seule une faille critique passe, si tu l'as demandé. */
export function canSendNow(
  alert: { type: AlertType; critical: boolean },
  settings: AlertSettings,
  now: Date,
): boolean {
  if (!settings.quietHours || !isQuietTime(now, settings.timeZone)) return true;
  return settings.criticalAtNight && alert.type === "VULNERABILITY" && alert.critical;
}

function shorten(text: string, max = BODY_MAX): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

/**
 * « Faille critique · Next.js », « Grosse annonce · IA » : ce qui se passe, puis la carte
 * du brief, ou le titre.
 */
export function messageFor(story: AlertCandidate, type: AlertType, critical: boolean): PushMessage {
  const label = { VULNERABILITY: critical ? "Faille critique" : "Faille", MAJOR_RELEASE: "Version majeure", BIG_NEWS: "Grosse annonce" }[type];
  const names =
    type === "BIG_NEWS"
      ? RADAR_LABELS[story.radar]
      : story.topics
          .slice(0, 2)
          .map((topic) => topic.name)
          .join(", ");
  return {
    title: `${label} · ${names}`,
    body: shorten(readStoryCard(story.card)?.passe ?? story.title),
    url: `/histoires/${story.id}`,
    tag: story.id,
    urgent: critical,
  };
}

/**
 * Ce qui part maintenant, ce qui attend 8 h, ce qui fait doublon. Les plus anciennes
 * d'abord : c'est l'ordre où elles sont arrivées.
 */
export function planAlerts(
  candidates: AlertCandidate[],
  settings: AlertSettings,
  now: Date,
  recent: RecentAlert[] = [],
): AlertPlan {
  const since = now.getTime() - ALERT_WINDOW_HOURS * HOUR_MS;
  const announced = new Set(recent.filter((alert) => alert.type === "MAJOR_RELEASE").flatMap((alert) => alert.topicIds));
  const plan: AlertPlan = { send: [], waiting: 0, repeats: 0 };
  const ordered = candidates
    .filter((story) => story.firstSeenAt.getTime() >= since)
    .sort((a, b) => a.firstSeenAt.getTime() - b.firstSeenAt.getTime());
  for (const story of ordered) {
    const type = alertTypeOf(story, settings);
    if (!type) continue;
    const topicIds = story.topics.map((topic) => topic.id);
    if (type === "MAJOR_RELEASE" && topicIds.some((id) => announced.has(id))) {
      plan.repeats += 1;
      continue;
    }
    const critical = type === "VULNERABILITY" && isCritical(story.items);
    if (!canSendNow({ type, critical }, settings, now)) {
      plan.waiting += 1;
      continue;
    }
    if (type === "MAJOR_RELEASE") for (const id of topicIds) announced.add(id);
    plan.send.push({ storyId: story.id, type, critical, topicIds, message: messageFor(story, type, critical) });
  }
  return plan;
}

/**
 * Une notification par alerte, ou une seule qui les regroupe et ouvre le brief. Celle-ci a
 * une étiquette neuve à chaque fois : sinon, elle remplacerait la précédente sans sonner.
 */
export function notificationsFor(alerts: PlannedAlert[], now: Date): PushMessage[] {
  if (alerts.length <= MAX_SEPARATE_ALERTS) return alerts.map((alert) => alert.message);
  const onTopics = alerts.every((alert) => alert.type !== "BIG_NEWS");
  return [
    {
      title: `${alerts.length} alertes${onTopics ? " sur tes sujets" : ""}`,
      body: shorten(alerts.map((alert) => alert.message.title).join(" ; ")),
      url: "/",
      tag: `alertes-${now.getTime()}`,
      urgent: alerts.some((alert) => alert.critical),
    },
  ];
}

/** Le bouton « Envoyer un test » de Réglages : chaque test sonne, même si le précédent est encore là. */
export function testMessage(now: Date): PushMessage {
  return {
    title: "sonar",
    body: "Les alertes arrivent bien sur cet appareil.",
    url: "/reglages",
    tag: `test-${now.getTime()}`,
    urgent: false,
  };
}
