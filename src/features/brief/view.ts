import { type FeedbackState, feedbackStateOf } from "@/features/feedback/view";
import type { DismissReason, Radar, SourceType, StoryType, UserStoryStatus } from "@/generated/prisma/enums";
import { formatCount, timeAgo } from "@/lib/format";
import { readStoryCard, type StoryCard } from "@/server/ai/schemas";
import { TODAY_HOURS } from "@/server/ranking/brief";
import { VOTE_THRESHOLDS } from "@/server/ranking/maturation";

// Ce que le brief affiche, tiré des histoires et de leurs articles. Des fonctions pures :
// la page ne fait que les appeler.

/** « Depuis ta dernière visite », « Aujourd'hui », « Cette semaine », dans l'ordre des onglets. */
export type BriefPeriod = "since" | "today" | "week";

export const PERIODS: Record<BriefPeriod, { label: string; hours: number; param: string }> = {
  // Sa durée dépend de ton absence : voir visit.ts.
  since: { label: "Depuis ta visite", hours: 0, param: "depuis" },
  today: { label: "Aujourd\u2019hui", hours: TODAY_HOURS, param: "jour" },
  week: { label: "Cette semaine", hours: 7 * 24, param: "semaine" },
};

/** L'onglet et le titre de la vue « Depuis » : « Depuis ta visite, 19 j ». */
export function catchUpLabels(days: number): { tab: string; title: string } {
  return {
    tab: `Depuis ta visite, ${days}\u00a0j`,
    title: `Depuis ta dernière visite, il y a ${days === 1 ? "1 jour" : `${days} jours`}`,
  };
}

export const RADARS: { id: Radar; label: string; param: string; dot: string }[] = [
  { id: "WEB", label: "Web", param: "web", dot: "bg-radar-web" },
  { id: "MOBILE", label: "Mobile", param: "mobile", dot: "bg-radar-mobile" },
  { id: "AI", label: "IA", param: "ia", dot: "bg-radar-ia" },
];

const TYPE_LABELS: Record<StoryType, string> = {
  VULNERABILITY: "Faille",
  MAJOR_RELEASE: "Version majeure",
  RELEASE: "Version",
  ANNOUNCEMENT: "Annonce",
  NEW_MODEL: "Nouveau modèle",
  REWRITE: "Réécriture",
  POLICY: "Règle",
  TOOL: "Outil",
  ANALYSIS: "Analyse",
  TUTORIAL: "Tuto",
  DISCUSSION: "Discussion",
};

/** Le nom d'une plateforme de discussions, quelle que soit la recherche qui l'a trouvée. */
const PLATFORMS: Partial<Record<SourceType, { name: string; unit: [string, string] }>> = {
  HACKERNEWS: { name: "Hacker News", unit: ["point", "points"] },
  LOBSTERS: { name: "Lobsters", unit: ["point", "points"] },
  DEVTO: { name: "dev.to", unit: ["réaction", "réactions"] },
};

/** Le filtre du brief : un radar, ou ce qui touche tes sujets. */
export type BriefFilter = Radar | "TOPICS";
const TOPICS_PARAM = "sujets";

export type BriefItem = {
  url: string;
  excerpt: string | null;
  points: number | null;
  source: { name: string; type: SourceType; trust: number };
};

export type BriefStory = {
  id: string;
  title: string;
  radar: Radar;
  type: StoryType | null;
  firstSeenAt: Date;
  /** La carte écrite par l'IA (Story.card), à vérifier avant de l'afficher. */
  card?: unknown;
  /** Tes sujets que l'histoire touche. */
  topics?: { topic: { name: string } }[];
  /** Ton retour sur elle, s'il y en a un. */
  userStories?: { status: UserStoryStatus; reason: DismissReason | null }[];
  items: BriefItem[];
};

export type StoryView = {
  id: string;
  title: string;
  /** Le lien de la source la plus sûre. */
  url: string;
  excerpt: string | null;
  /** La carte de l'IA ; sans elle, l'extrait de la source tient lieu de résumé. */
  card: StoryCard | null;
  radar: (typeof RADARS)[number];
  /** Les noms de tes sujets touchés, pour « Tes sujets : PHP, WordPress ». */
  topics: string[];
  type: { label: string; warning: boolean } | null;
  age: string;
  /** « Hacker News, Lobsters · 412 points sur Hacker News ». */
  meta: string;
  /** Ton retour : gardée, ou « Pas pour moi » avec sa raison. */
  feedback: FeedbackState;
};

/**
 * La période et le radar demandés dans l'URL, avec des valeurs par défaut sûres. Sans
 * période, celle par défaut ; « depuis » seulement si l'onglet existe (absence d'un jour).
 */
export function readBriefParams(
  params: Record<string, string | string[] | undefined>,
  { defaultPeriod = "today", canCatchUp = false }: { defaultPeriod?: BriefPeriod; canCatchUp?: boolean } = {},
) {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const asked = (Object.keys(PERIODS) as BriefPeriod[]).find((id) => PERIODS[id].param === first(params.vue));
  const period: BriefPeriod = asked === "since" && !canCatchUp ? "today" : (asked ?? defaultPeriod);
  const wanted = first(params.radar);
  const radar: BriefFilter | null = wanted === TOPICS_PARAM ? "TOPICS" : (RADARS.find((r) => r.param === wanted)?.id ?? null);
  return { period, radar, showAll: first(params.tout) === "1" };
}

/** L'adresse d'une vue du brief : `/` pour la vue par défaut, `/?vue=semaine&radar=ia`… */
export function briefHref({
  period,
  radar,
  showAll,
  defaultPeriod = "today",
}: {
  period: BriefPeriod;
  radar?: BriefFilter | null;
  showAll?: boolean;
  defaultPeriod?: BriefPeriod;
}): string {
  const query = new URLSearchParams();
  if (period !== defaultPeriod) query.set("vue", PERIODS[period].param);
  const radarParam = radar === "TOPICS" ? TOPICS_PARAM : RADARS.find((r) => r.id === radar)?.param;
  if (radarParam) query.set("radar", radarParam);
  if (showAll) query.set("tout", "1");
  const search = query.toString();
  return search ? `/?${search}` : "/";
}

function byTrust(items: BriefItem[]): BriefItem[] {
  return [...items].sort((a, b) => b.source.trust - a.source.trust || (b.points ?? 0) - (a.points ?? 0));
}

function metaOf(items: BriefItem[]): string {
  const names = [...new Set(items.map((item) => PLATFORMS[item.source.type]?.name ?? item.source.name))];
  // Les votes ne s'affichent qu'à partir du seuil de maturation : « 1 point » n'apprend rien.
  const voted = items
    .filter((item) => {
      const threshold = VOTE_THRESHOLDS[item.source.type];
      return threshold !== undefined && (item.points ?? 0) >= threshold;
    })
    .sort((a, b) => (b.points ?? 0) - (a.points ?? 0))[0];
  let votes = "";
  if (voted) {
    const platform = PLATFORMS[voted.source.type];
    const points = voted.points ?? 0;
    const unit = platform ? platform.unit[points > 1 ? 1 : 0] : "votes";
    // « sur Hacker News » seulement quand d'autres sources sont citées à côté.
    votes = `${formatCount(points)} ${unit}${platform && names.length > 1 ? ` sur ${platform.name}` : ""}`;
  }
  return [names.join(", "), votes].filter(Boolean).join(" · ");
}

export function toStoryView(story: BriefStory, now: Date): StoryView {
  const sorted = byTrust(story.items);
  const radar = RADARS.find((r) => r.id === story.radar) ?? RADARS[0];
  return {
    id: story.id,
    title: story.title,
    url: sorted[0]?.url ?? "#",
    // Le texte d'un post HN est parfois une liste de liens : ce n'est pas un résumé.
    excerpt: sorted.find((item) => item.excerpt && !/^https?:\/\//.test(item.excerpt))?.excerpt ?? null,
    card: readStoryCard(story.card),
    radar,
    topics: (story.topics ?? []).map((link) => link.topic.name).sort((a, b) => a.localeCompare(b)),
    type: story.type ? { label: TYPE_LABELS[story.type], warning: story.type === "VULNERABILITY" } : null,
    age: timeAgo(story.firstSeenAt, now),
    meta: metaOf(story.items),
    feedback: feedbackStateOf(story.userStories?.[0]),
  };
}
