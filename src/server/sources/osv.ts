import { canonicalUrl } from "./canonical-url";
import { getJson, postJson, SourceFetchError } from "./http";
import { cleanTitle, stripMarkdown, toExcerpt } from "./text";
import type { FetchContext, Fetcher, RawItem } from "./types";

// Les failles d'un paquet de tes sujets, par l'API OSV (gratuite, sans clé). Elle réunit les
// avis de GitHub et ceux des écosystèmes (Go, PyPI…), y compris les failles moyennes que la
// source « Avis de sécurité GitHub » des radars laisse de côté.
//
// Deux temps, pour ne pas télécharger toute l'histoire du paquet à chaque passage (1,2 Mo
// pour symfony/symfony) : la liste légère des failles, avec leur date de modification, puis
// le détail des seules nouvelles. Les failles publiées à moins de 24 h d'écart forment un
// seul article : Laravel en a publié 20 le 3 décembre 2026, de part et d'autre de minuit
// UTC, qui auraient sinon rempli le brief.

const API = "https://api.osv.dev/v1";
/** La fenêtre de la collecte : au-delà, une faille n'entre plus (store.ts). */
const WINDOW_DAYS = 7;
/** Détails lus au plus par passage : le reste attend le suivant. */
const MAX_DETAILS = 25;
/** Les failles déjà vues, gardées dans l'ETag de la source : assez pour une semaine. */
const MAX_SEEN = 300;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Les failles d'une même vague : publiées à moins de 24 h de la première. */
const WAVE_MS = DAY_MS;

type Severity = "CRITICAL" | "HIGH" | "MODERATE" | "LOW";

const SEVERITY_RANK: Record<Severity | "UNKNOWN", number> = { CRITICAL: 0, HIGH: 1, MODERATE: 2, UNKNOWN: 3, LOW: 4 };
const SEVERITY_LABEL: Record<Severity | "UNKNOWN", string> = {
  CRITICAL: "critique",
  HIGH: "haute",
  MODERATE: "moyenne",
  UNKNOWN: "non précisée",
  LOW: "basse",
};

type BatchResult = { results?: { vulns?: { id: string; modified: string }[] }[] };

export type OsvVuln = {
  id: string;
  summary?: string;
  details?: string;
  aliases?: string[];
  published?: string;
  withdrawn?: string;
  database_specific?: { severity?: string };
};

/** « npm:next » → npm et next. Le nom peut contenir « : » (Maven) ou « / » (Packagist). */
export function parsePackage(identifier: string): { ecosystem: string; name: string } | null {
  const colon = identifier.indexOf(":");
  if (colon <= 0 || colon === identifier.length - 1) return null;
  return { ecosystem: identifier.slice(0, colon), name: identifier.slice(colon + 1) };
}

function severityOf(vuln: OsvVuln): Severity | "UNKNOWN" {
  const value = vuln.database_specific?.severity?.toUpperCase();
  return value === "CRITICAL" || value === "HIGH" || value === "MODERATE" || value === "LOW" ? value : "UNKNOWN";
}

/** L'avis GitHub s'il existe : la même page que la source des radars, donc la même histoire. */
function ghsaOf(vuln: OsvVuln): string | null {
  if (vuln.id.startsWith("GHSA-")) return vuln.id;
  return vuln.aliases?.find((alias) => alias.startsWith("GHSA-")) ?? null;
}

function pageOf(vuln: OsvVuln): string | null {
  const ghsa = ghsaOf(vuln);
  return canonicalUrl(ghsa ? `https://github.com/advisories/${ghsa}` : `https://osv.dev/vulnerability/${vuln.id}`);
}

function readSeen(etag: string | null | undefined): string[] {
  if (!etag) return [];
  try {
    const parsed: unknown = JSON.parse(etag);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Les articles tirés des failles lues : un par vague de publication, la plus grave en tête.
 * Les doublons entre bases (GO-… et GHSA-… pour la même faille) n'en font qu'une, les
 * failles basses et retirées sont écartées. Fonction pure, testée.
 */
export function osvItems(vulns: OsvVuln[], pkg: { ecosystem: string; name: string }, now: Date): RawItem[] {
  const oldest = now.getTime() - WINDOW_DAYS * DAY_MS;
  const kept = new Map<string, OsvVuln>();
  // Les avis GitHub d'abord : ils portent la gravité.
  for (const vuln of [...vulns].sort((a, b) => Number(!a.id.startsWith("GHSA-")) - Number(!b.id.startsWith("GHSA-")))) {
    const published = Date.parse(vuln.published ?? "");
    if (vuln.withdrawn || Number.isNaN(published) || published < oldest || severityOf(vuln) === "LOW") continue;
    const key = ghsaOf(vuln) ?? vuln.id;
    if (!kept.has(key)) kept.set(key, vuln);
  }

  const waves: OsvVuln[][] = [];
  const byDate = [...kept.values()].sort((a, b) => Date.parse(a.published ?? "") - Date.parse(b.published ?? ""));
  for (const vuln of byDate) {
    const wave = waves.at(-1);
    if (wave && Date.parse(vuln.published ?? "") - Date.parse(wave[0].published ?? "") < WAVE_MS) wave.push(vuln);
    else waves.push([vuln]);
  }

  const label = `${pkg.name} (${pkg.ecosystem})`;
  return waves.flatMap((group): RawItem[] => {
    const sorted = [...group].sort((a, b) => SEVERITY_RANK[severityOf(a)] - SEVERITY_RANK[severityOf(b)]);
    const top = sorted[0];
    const url = pageOf(top);
    if (!url) return [];
    const publishedAt = new Date(Math.max(...sorted.map((vuln) => Date.parse(vuln.published ?? ""))));
    const summaryOf = (vuln: OsvVuln) => cleanTitle(vuln.summary?.trim() || vuln.id);
    if (sorted.length === 1) {
      return [
        {
          url,
          title: summaryOf(top),
          excerpt: toExcerpt(`Gravité ${SEVERITY_LABEL[severityOf(top)]}. ${label}. ${stripMarkdown(top.details ?? "")}`),
          publishedAt,
          points: null,
        },
      ];
    }
    const counts = Object.entries(
      sorted.reduce<Record<string, number>>((acc, vuln) => {
        const severity = SEVERITY_LABEL[severityOf(vuln)];
        acc[severity] = (acc[severity] ?? 0) + 1;
        return acc;
      }, {}),
    )
      .map(([severity, count]) => `${count} de gravité ${severity}`)
      .join(", ");
    return [
      {
        url,
        title: cleanTitle(`${pkg.name} : ${sorted.length} failles publiées, dont « ${summaryOf(top)} »`),
        excerpt: toExcerpt(`${label}, ${counts}. ${sorted.slice(0, 4).map(summaryOf).join(" ; ")}`, 400),
        publishedAt,
        points: null,
      },
    ];
  });
}

/**
 * identifier = « écosystème:nom », comme OSV les nomme : « npm:next »,
 * « Packagist:laravel/framework », « Go:stdlib ». L'ETag garde les failles déjà vues.
 */
export const fetchOsv: Fetcher = async (identifier, context: FetchContext) => {
  const pkg = parsePackage(identifier);
  if (!pkg) throw new SourceFetchError(`Paquet OSV illisible : ${identifier}`);
  const now = context.now ?? new Date();
  const batch = await postJson<BatchResult>(`${API}/querybatch`, { queries: [{ package: pkg }] }, context);
  const listed = batch.results?.[0]?.vulns ?? [];

  const seen = readSeen(context.etag);
  const seenSet = new Set(seen);
  const oldest = now.getTime() - WINDOW_DAYS * DAY_MS;
  const fresh = listed
    .filter((vuln) => !seenSet.has(vuln.id) && Date.parse(vuln.modified) >= oldest)
    .sort((a, b) => Date.parse(b.modified) - Date.parse(a.modified))
    .slice(0, MAX_DETAILS);
  if (fresh.length === 0 && context.etag) return { status: "not-modified" };

  const vulns: OsvVuln[] = [];
  for (let i = 0; i < fresh.length; i += 5) {
    const read = await Promise.all(
      fresh.slice(i, i + 5).map(async (vuln) => {
        const fetched = await getJson<OsvVuln>(`${API}/vulns/${encodeURIComponent(vuln.id)}`, { ...context, etag: null });
        return fetched.status === "ok" ? fetched.data : null;
      }),
    );
    vulns.push(...read.filter((vuln): vuln is OsvVuln => vuln !== null));
  }

  // Une faille vue sous un autre nom (GO-… après GHSA-…) ne revient pas : ses alias aussi.
  const already = new Set(seen);
  const unseen = vulns.filter((vuln) => ![vuln.id, ...(vuln.aliases ?? [])].some((id) => already.has(id)));
  const nextSeen = [...seen, ...vulns.flatMap((vuln) => [vuln.id, ...(vuln.aliases ?? [])])];
  const etag = JSON.stringify([...new Set(nextSeen)].slice(-MAX_SEEN));
  return { status: "ok", items: osvItems(unseen, pkg, now), etag };
};
