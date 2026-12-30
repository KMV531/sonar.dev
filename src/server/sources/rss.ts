import { XMLParser } from "fast-xml-parser";

import { canonicalUrl } from "./canonical-url";
import { getText } from "./http";
import { cleanTitle, decodeEntities, stripHtml, toExcerpt } from "./text";
import type { Fetcher, RawItem } from "./types";

// RSS 2.0 et Atom : la plupart des blogs officiels, et l'API d'arXiv.

/** Au-delà, les vieux articles d'un flux (Node.js en garde plus de 1 000) sont ignorés. */
export const MAX_ITEMS_PER_FEED = 50;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  htmlEntities: true,
  isArray: (name) => ["item", "entry", "link"].includes(name),
  // Le contenu Atom est gardé brut : analysé, le XHTML perdrait l'ordre du texte et des balises.
  stopNodes: ["feed.entry.content", "feed.entry.summary"],
});

type Node = string | number | { "#text"?: string | number; "@_href"?: string; "@_rel"?: string };

function textOf(node: unknown): string {
  if (node == null) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return textOf(node[0]);
  if (typeof node === "object" && "#text" in node) return String((node as { "#text": unknown })["#text"] ?? "");
  return "";
}

/**
 * Le texte d'un contenu Atom brut, selon son type : « xhtml » (de vraies balises, comme
 * chez php.net), « html » (des balises échappées) ou du texte.
 */
function atomText(node: unknown): string {
  const raw = textOf(node).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  if (!raw) return "";
  const type = typeof node === "object" && node !== null && "@_type" in node ? String(node["@_type"]) : "text";
  return type === "xhtml" ? stripHtml(raw) : stripHtml(decodeEntities(raw));
}

function linkOf(links: Node[] | undefined, guid: unknown): string {
  for (const link of links ?? []) {
    if (typeof link === "string") return link;
    if (typeof link === "object" && link["@_href"] && (!link["@_rel"] || link["@_rel"] === "alternate")) {
      return link["@_href"];
    }
  }
  const firstHref = links?.find((link) => typeof link === "object" && link["@_href"]);
  if (firstHref && typeof firstHref === "object" && firstHref["@_href"]) return firstHref["@_href"];
  const fromGuid = textOf(guid);
  return /^https?:\/\//.test(fromGuid) ? fromGuid : "";
}

function dateOf(...candidates: unknown[]): Date | null {
  for (const candidate of candidates) {
    const time = Date.parse(textOf(candidate));
    if (Number.isFinite(time)) return new Date(time);
  }
  return null;
}

type FeedEntry = Record<string, unknown> & { link?: Node[] };

/** Les articles d'un flux RSS ou Atom, du plus récent au plus ancien. */
export function parseFeed(xml: string, feedUrl: string): RawItem[] {
  const doc = parser.parse(xml) as Record<string, Record<string, unknown> | undefined>;
  const entries: FeedEntry[] =
    ((doc.rss?.channel as Record<string, unknown> | undefined)?.item as FeedEntry[] | undefined) ??
    (doc.feed?.entry as FeedEntry[] | undefined) ??
    (doc["rdf:RDF"]?.item as FeedEntry[] | undefined) ??
    [];

  // Des articles qui ne diffèrent que par l'ancre (#…) gardent leur ancre, sinon ils se confondraient.
  const links = entries.map((entry) => linkOf(entry.link, entry.guid ?? entry.id));
  const withoutHash = links.map((link) => canonicalUrl(link, feedUrl));
  const counts = new Map<string, number>();
  for (const url of withoutHash) if (url) counts.set(url, (counts.get(url) ?? 0) + 1);

  const items: RawItem[] = [];
  for (const [index, entry] of entries.entries()) {
    const shared = (counts.get(withoutHash[index] ?? "") ?? 0) > 1;
    const url = shared ? canonicalUrl(links[index], feedUrl, true) : withoutHash[index];
    const title = cleanTitle(textOf(entry.title));
    const publishedAt = dateOf(entry.pubDate, entry.published, entry["dc:date"], entry.updated);
    // Sans adresse, sans titre ou sans date, impossible de dédoublonner ou de dater : on passe.
    if (!url || !title || !publishedAt) continue;
    const body =
      stripHtml(textOf(entry.description)) ||
      atomText(entry.summary) ||
      atomText(entry.content) ||
      stripHtml(textOf(entry["content:encoded"]));
    items.push({ url, title, excerpt: toExcerpt(body), publishedAt, points: null });
  }
  return items
    .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime())
    .slice(0, MAX_ITEMS_PER_FEED);
}

/**
 * À la fin de l'URL d'un flux : n'en garder que les annonces de version, les titres qui
 * commencent par le nom de la source suivi d'un numéro (« PostgreSQL 18.1, 17.7… Released! »).
 * Le flux d'actus de PostgreSQL annonce aussi pgbadger, pgCluu ou LibreDB Studio : notés 2
 * par l'IA et portés par la confiance d'une source officielle, ils étaient en tête de la
 * semaine (vu le 30 décembre 2026). Une ancre n'est jamais envoyée au serveur.
 */
export const VERSIONS_ONLY = "#versions";

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** « PostgreSQL 18.1, 17.7… Released! » ou « PostgreSQL 19 Beta 1 Released! », pas « pgbadger v14.0 ». */
export function isVersionTitle(title: string, name: string): boolean {
  return new RegExp(`^${escapeRegExp(name.trim())}\\s+v?\\d`, "i").test(title);
}

/** identifier = l'URL du flux, suivie de VERSIONS_ONLY pour n'en garder que les versions. */
export const fetchRss: Fetcher = async (identifier, context) => {
  const versionsOnly = identifier.endsWith(VERSIONS_ONLY);
  const url = versionsOnly ? identifier.slice(0, -VERSIONS_ONLY.length) : identifier;
  const fetched = await getText(url, context, {
    Accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.8",
  });
  if (fetched.status === "not-modified") return fetched;
  const items = parseFeed(fetched.body, url);
  if (!versionsOnly) return { status: "ok", items, etag: fetched.etag };
  // Sans le nom de la source, impossible de reconnaître ses versions : rien plutôt que tout.
  const name = context.name;
  return { status: "ok", items: name ? items.filter((item) => isVersionTitle(item.title, name)) : [], etag: fetched.etag };
};

/** identifier = la requête arXiv, ex. « cat:cs.CL OR cat:cs.AI ». Les 20 derniers articles. */
export const fetchArxiv: Fetcher = async (identifier, context) => {
  const url =
    "https://export.arxiv.org/api/query?" +
    new URLSearchParams({
      search_query: identifier,
      sortBy: "submittedDate",
      sortOrder: "descending",
      max_results: "20",
    }).toString();
  return fetchRss(url, context);
};
