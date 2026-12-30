import { canonicalUrl } from "./canonical-url";
import { getJson } from "./http";
import { cleanTitle, stripHtml, toExcerpt } from "./text";
import type { Fetcher, RawItem } from "./types";

// Les sources communautaires, celles qui apportent des votes : Hacker News, Lobsters, dev.to.

// ─── Hacker News (API Algolia, gratuite, sans clé) ───────────────────

const HN_API = "https://hn.algolia.com/api/v1";
/** Les recherches remontent 48 h : assez pour suivre les votes pendant la maturation. */
const HN_SEARCH_WINDOW_HOURS = 48;

type HnHit = {
  objectID: string;
  title?: string | null;
  url?: string | null;
  points?: number | null;
  created_at: string;
  story_text?: string | null;
};

function hnItem(hit: HnHit): RawItem | null {
  // Ask HN et les textes sans lien : on pointe vers la discussion.
  const url = canonicalUrl(hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`);
  const title = cleanTitle(hit.title ?? "");
  const publishedAt = new Date(hit.created_at);
  if (!url || !title || Number.isNaN(publishedAt.getTime())) return null;
  return {
    url,
    title,
    excerpt: hit.story_text ? toExcerpt(stripHtml(hit.story_text)) : null,
    publishedAt,
    points: hit.points ?? 0,
  };
}

/**
 * Les titres qui contiennent un des termes en entier, au pluriel près. Algolia, lui, est
 * tolérant (préfixes, fautes de frappe) : « iOS » ramenait « macOS », « OS/2 » ou « Cucode »,
 * soit 270 articles hors sujet sur 276 en une semaine.
 */
export function titleMatcher(terms: string[]): RegExp {
  const alternatives = terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"));
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives.join("|")})s?(?![\\p{L}\\p{N}])`, "iu");
}

/**
 * identifier = « front_page » (la page d'accueil), ou « search:LLM|GPT|… » : chaque terme
 * est cherché dans les titres des 48 dernières heures, et les résultats sont fusionnés.
 */
export const fetchHackerNews: Fetcher = async (identifier, context) => {
  let urls: string[];
  let matcher: RegExp | null = null;
  if (identifier === "front_page") {
    urls = [`${HN_API}/search?tags=front_page&hitsPerPage=50`];
  } else if (identifier.startsWith("search:")) {
    const since = Math.floor((context.now ?? new Date()).getTime() / 1000) - HN_SEARCH_WINDOW_HOURS * 3600;
    const terms = identifier
      .slice("search:".length)
      .split("|")
      .map((term) => term.trim())
      .filter(Boolean);
    matcher = titleMatcher(terms);
    urls = terms.map(
        (term) =>
          `${HN_API}/search_by_date?` +
          new URLSearchParams({
            query: term,
            tags: "story",
            restrictSearchableAttributes: "title",
            numericFilters: `created_at_i>${since}`,
            hitsPerPage: "50",
          }).toString(),
      );
  } else {
    throw new Error(`Identifiant Hacker News inconnu : ${identifier}`);
  }

  // Un terme après l'autre, exprès : envoyés en même temps depuis Vercel, dont les IP sont
  // partagées, l'API Algolia de HN ralentit au-delà du délai de 10 s (vu le 30 décembre).
  // À la suite, les 10 termes de l'IA prennent une trentaine de secondes : le passage a
  // jusqu'à 300 s (route /api/inngest).
  // Pas d'ETag ici : les votes changent à chaque passage, c'est justement ce qu'on veut suivre.
  // Un terme lent ou en erreur est sauté : ses articles reviendront au passage suivant, la
  // recherche couvrant 48 h. La source n'échoue que si tous ses termes échouent (vu deux fois
  // le 30 décembre : un seul terme lent faisait échouer les 10 de l'IA).
  const seen = new Map<string, RawItem>();
  const failures: unknown[] = [];
  for (const url of urls) {
    const fetched = await getJson<{ hits: HnHit[] }>(url, { ...context, etag: null }).catch((error: unknown) => {
      failures.push(error);
      return null;
    });
    if (fetched?.status !== "ok") continue;
    for (const hit of fetched.data.hits ?? []) {
      const item = hnItem(hit);
      if (!item || seen.has(item.url) || (matcher && !matcher.test(item.title))) continue;
      seen.set(item.url, item);
    }
  }
  if (failures.length === urls.length) throw failures[0];
  return { status: "ok", items: [...seen.values()], etag: null };
};

// ─── Lobsters ────────────────────────────────────────────────────────

type LobstersStory = {
  title: string;
  url?: string;
  comments_url: string;
  score: number;
  created_at: string;
  description_plain?: string;
};

/** identifier = « hottest ». */
export const fetchLobsters: Fetcher = async (identifier, context) => {
  const fetched = await getJson<LobstersStory[]>(`https://lobste.rs/${identifier}.json`, { ...context, etag: null });
  if (fetched.status !== "ok") return fetched;
  const items = fetched.data.flatMap((story): RawItem[] => {
    const url = canonicalUrl(story.url || story.comments_url);
    const title = cleanTitle(story.title);
    const publishedAt = new Date(story.created_at);
    if (!url || !title || Number.isNaN(publishedAt.getTime())) return [];
    return [{ url, title, excerpt: toExcerpt(story.description_plain ?? ""), publishedAt, points: story.score }];
  });
  return { status: "ok", items, etag: null };
};

// ─── dev.to (API publique, sans clé) ─────────────────────────────────

type DevtoArticle = {
  title: string;
  url: string;
  description?: string | null;
  published_at: string;
  public_reactions_count?: number;
};

/** identifier = « top=7 » : les articles les plus aimés des 7 derniers jours. */
export const fetchDevto: Fetcher = async (identifier, context) => {
  const fetched = await getJson<DevtoArticle[]>(`https://dev.to/api/articles?${identifier}&per_page=30`, {
    ...context,
    etag: null,
  });
  if (fetched.status !== "ok") return fetched;
  const items = fetched.data.flatMap((article): RawItem[] => {
    const url = canonicalUrl(article.url);
    const title = cleanTitle(article.title);
    const publishedAt = new Date(article.published_at);
    if (!url || !title || Number.isNaN(publishedAt.getTime())) return [];
    return [
      {
        url,
        title,
        excerpt: toExcerpt(article.description ?? ""),
        publishedAt,
        points: article.public_reactions_count ?? 0,
      },
    ];
  });
  return { status: "ok", items, etag: null };
};
