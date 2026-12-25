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

/** Les préversions que GitHub ne marque pas toujours comme telles. */
const PRERELEASE_TAG = /(canary|nightly|alpha|beta|preview|[-.]rc\.?\d*|[-.]dev\.?\d*|[-.]pre\b)/i;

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
 * Si le dépôt ne publie que des tags (Flutter depuis 2024), on lit son flux releases.atom,
 * qui les liste avec leur date.
 */
export const fetchGithubReleases: Fetcher = async (identifier, context) => {
  const fetched = await getJson<Release[]>(`${API}/repos/${identifier}/releases?per_page=20`, context, headers(context));
  if (fetched.status !== "ok") return fetched;
  const repo = identifier.split("/")[1] ?? identifier;
  const items = fetched.data.flatMap((release): RawItem[] => {
    if (release.draft || release.prerelease || PRERELEASE_TAG.test(release.tag_name)) return [];
    const url = canonicalUrl(release.html_url);
    const label = release.name?.trim() || release.tag_name;
    const title = cleanTitle(label.toLowerCase().includes(repo.toLowerCase()) ? label : `${repo} ${label}`);
    const publishedAt = release.published_at ? new Date(release.published_at) : null;
    if (!url || !publishedAt) return [];
    return [{ url, title, excerpt: toExcerpt(stripMarkdown(release.body ?? "")), publishedAt, points: null }];
  });
  if (items.length > 0) return { status: "ok", items, etag: fetched.etag };
  return { status: "ok", items: await stableTagsFromFeed(identifier, repo, context), etag: fetched.etag };
};

/** Les tags stables du flux releases.atom. Leur titre est un message de commit : on le refait. */
async function stableTagsFromFeed(identifier: string, repo: string, context: FetchContext): Promise<RawItem[]> {
  const feedUrl = `https://github.com/${identifier}/releases.atom`;
  const fetched = await getText(feedUrl, { ...context, etag: null });
  if (fetched.status !== "ok") return [];
  return parseFeed(fetched.body, feedUrl).flatMap((entry): RawItem[] => {
    const tag = decodeURIComponent(entry.url.split("/releases/tag/")[1] ?? "");
    if (!tag || PRERELEASE_TAG.test(tag)) return [];
    return [{ ...entry, title: `${repo} ${tag}`, excerpt: null }];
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
