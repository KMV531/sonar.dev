import type { SourceType } from "@/generated/prisma/enums";

import { fetchDevto, fetchHackerNews, fetchLobsters } from "./community";
import { fetchGithubAdvisories, fetchGithubReleases } from "./github";
import { fetchOsv } from "./osv";
import { fetchArxiv, fetchRss } from "./rss";
import type { FetchContext, FetchOutcome, Fetcher } from "./types";

export { RADAR_SOURCES, TRUST_BY_KIND } from "./radars";
export { VERSIONS_ONLY } from "./rss";
export type { FetchContext, FetchOutcome, RawItem, SourceDefinition } from "./types";

/** Un collecteur par type de source. Reddit n'en a pas : il est fermé aux requêtes anonymes. */
const FETCHERS: Partial<Record<SourceType, Fetcher>> = {
  RSS: fetchRss,
  ARXIV: fetchArxiv,
  HACKERNEWS: fetchHackerNews,
  LOBSTERS: fetchLobsters,
  DEVTO: fetchDevto,
  GITHUB_RELEASES: fetchGithubReleases,
  GITHUB_ADVISORIES: fetchGithubAdvisories,
  OSV: fetchOsv,
};

/** Ramène les articles d'une source. Lève une erreur si elle ne répond pas correctement. */
export async function fetchSource(
  source: { type: SourceType; identifier: string },
  context: FetchContext = {},
): Promise<FetchOutcome> {
  const fetcher = FETCHERS[source.type];
  if (!fetcher) throw new Error(`Aucun collecteur pour les sources ${source.type}`);
  return fetcher(source.identifier, context);
}
