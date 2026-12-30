import { canonicalUrl } from "./canonical-url";
import { getJson, getText, SourceFetchError } from "./http";
import { parseFeed } from "./rss";
import { cleanTitle, stripMarkdown, toExcerpt } from "./text";
import type { FetchContext, Fetcher, RawItem } from "./types";

// L'API GitHub, avec ton jeton (5 000 requêtes par heure) : les versions d'un dépôt,
// et la base d'avis de sécurité.

const API = "https://api.github.com";

function headers(context: FetchContext): Record<string, string> {
  if (!context.githubToken) throw new SourceFetchError("GITHUB_TOKEN manquant pour l'API GitHub");
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${context.githubToken}`,
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

// ─── Versions d'un dépôt ─────────────────────────────────────────────

/**
 * Les préversions que GitHub ne marque pas toujours comme telles, y compris celles de
 * Python (« v3.16.0a3 », « v3.15.0rc1 ») et de PostgreSQL (« REL_19_RC1 »).
 */
const PRERELEASE_TAG = /(canary|nightly|alpha|beta|preview|[-._]rc\.?\d*|[-.]dev\.?\d*|[-.]pre\b|\d(?:a|b|rc)\d+$)/i;

/** Assez pour trouver une version stable derrière les canaries quotidiennes de Next.js. */
const RELEASES_PER_PAGE = 50;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Une version du projet lui-même, pas d'un de ses petits paquets : « v16.5.3 », « 1.101.0 »,
 * « svelte@5.64.0 », « bun-v1.5.0 », « php-8.6.1 », « go1.27.5 ». Écartés : « @astrojs/… »,
 * « plugin-legacy@… », « vscode-typescript/v1.1.0 », « vsix-22.3.0 ».
 */
export function isMainRelease(tag: string, identifier: string): boolean {
  const names = identifier.split("/").filter(Boolean).map(escapeRegExp).join("|");
  return new RegExp(`^(?:v?\\d|(?:${names})[-@_]?v?\\d)`, "i").test(tag);
}

const isStableTag = (tag: string, identifier: string) => !PRERELEASE_TAG.test(tag) && isMainRelease(tag, identifier);

type Release = {
  tag_name: string;
  name: string | null;
  html_url: string;
  body: string | null;
  draft: boolean;
  prerelease: boolean;
  published_at: string | null;
};

/**
 * identifier = « owner/repo ». Les versions publiées, sans brouillons ni préversions.
 * Si le dépôt ne publie que des tags (Flutter depuis 2024, Python, Go), on lit son flux
 * releases.atom, qui les liste avec leur date. Le titre commence par le nom de la source :
 * « Vue.js v3.5.48 » plutôt que « core v3.5.48 ».
 */
export const fetchGithubReleases: Fetcher = async (identifier, context) => {
  const fetched = await getJson<Release[]>(
    `${API}/repos/${identifier}/releases?per_page=${RELEASES_PER_PAGE}`,
    context,
    headers(context),
  );
  if (fetched.status !== "ok") return fetched;
  const repo = identifier.split("/")[1] ?? identifier;
  const name = context.name ?? repo;
  const items = fetched.data.flatMap((release): RawItem[] => {
    if (release.draft || release.prerelease || !isStableTag(release.tag_name, identifier)) return [];
    const url = canonicalUrl(release.html_url);
    const label = release.name?.trim() || release.tag_name;
    const named = [name, repo].some((n) => label.toLowerCase().includes(n.toLowerCase()));
    const title = cleanTitle(named ? label : `${name} ${label}`);
    const publishedAt = release.published_at ? new Date(release.published_at) : null;
    if (!url || !publishedAt) return [];
    return [{ url, title, excerpt: toExcerpt(stripMarkdown(release.body ?? "")), publishedAt, points: null }];
  });
  if (items.length > 0) return { status: "ok", items, etag: fetched.etag };
  return { status: "ok", items: await stableTagsFromFeed(identifier, name, context), etag: fetched.etag };
};

/** Les tags stables du flux releases.atom. Leur titre est un message de commit : on le refait. */
async function stableTagsFromFeed(identifier: string, name: string, context: FetchContext): Promise<RawItem[]> {
  const feedUrl = `https://github.com/${identifier}/releases.atom`;
  const fetched = await getText(feedUrl, { ...context, etag: null });
  if (fetched.status !== "ok") return [];
  return parseFeed(fetched.body, feedUrl).flatMap((entry): RawItem[] => {
    const tag = decodeURIComponent(entry.url.split("/releases/tag/")[1] ?? "");
    if (!tag || !isStableTag(tag, identifier)) return [];
    return [{ ...entry, title: `${name} ${tag}`, excerpt: null }];
  });
}

// ─── Avis de sécurité ────────────────────────────────────────────────

/** Les écosystèmes d'un développeur web, mobile ou IA. Les autres sont ignorés. */
export const ADVISORY_ECOSYSTEMS = new Set(["npm", "composer", "pip", "pub", "swift", "maven", "go"]);

type Advisory = {
  ghsa_id: string;
  summary: string;
  description: string | null;
  severity: string;
  html_url: string;
  published_at: string;
  vulnerabilities: { package: { ecosystem: string; name: string } | null }[] | null;
};

/** identifier = les gravités voulues, ex. « critical,high ». Seulement les avis vérifiés. */
export const fetchGithubAdvisories: Fetcher = async (identifier, context) => {
  const items: RawItem[] = [];
  for (const severity of identifier.split(",").map((s) => s.trim()).filter(Boolean)) {
    const url =
      `${API}/advisories?` +
      new URLSearchParams({ type: "reviewed", severity, sort: "published", direction: "desc", per_page: "50" }).toString();
    const fetched = await getJson<Advisory[]>(url, { ...context, etag: null }, headers(context));
    if (fetched.status !== "ok") continue;
    for (const advisory of fetched.data) {
      const packages = (advisory.vulnerabilities ?? [])
        .map((v) => v.package)
        .filter((p): p is { ecosystem: string; name: string } => !!p && ADVISORY_ECOSYSTEMS.has(p.ecosystem));
      if (packages.length === 0) continue;
      const pageUrl = canonicalUrl(advisory.html_url);
      const publishedAt = new Date(advisory.published_at);
      if (!pageUrl || Number.isNaN(publishedAt.getTime())) continue;
      const names = [...new Set(packages.map((p) => `${p.name} (${p.ecosystem})`))].slice(0, 3).join(", ");
      items.push({
        url: pageUrl,
        title: cleanTitle(advisory.summary),
        excerpt: toExcerpt(`Gravité ${severity}. ${names}. ${stripMarkdown(advisory.description ?? "")}`),
        publishedAt,
        points: null,
      });
    }
  }
  return { status: "ok", items, etag: null };
};
