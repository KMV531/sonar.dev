import "server-only";

import type { Radar } from "@/generated/prisma/enums";
import { chatJson, GroqRateLimitError, GroqResponseError, MODELS } from "@/server/ai/groq";
import { topicPrompt } from "@/server/ai/prompts/topic";
import { type AiTopic, type PackageEcosystem, radarOf, topicSchema } from "@/server/ai/schemas";
import { USER_AGENT } from "@/server/sources/http";

import { findInCatalog } from "./catalog";
import { cleanTerms, pruneRedundantAliases, relatesTo, sameSubject } from "./rules";

// Préparer un sujet (diagramme 6), une seule fois, quand tu l'ajoutes. Un sujet du catalogue
// est prêt tout de suite, sans token. Sinon, un appel à gpt-oss-120b propose ses alias, ses
// mots de contexte, son dépôt et ses paquets, et le code vérifie : le dépôt doit exister sur
// GitHub, ne pas être archivé et porter le nom du sujet ; un paquet doit exister dans son
// registre. Si Groq ne connaît pas le sujet ou ne répond pas, le sujet est gardé avec son
// seul nom : il suit les actus, et tu peux compléter ses alias dans Réglages.

export type PreparedTopic = {
  name: string;
  aliases: string[];
  contextTerms: string[];
  radar: Radar;
  repo: string | null;
  packages: string[];
  feed: string | null;
  /** D'où viennent ses règles : le catalogue, Groq, ou son nom seul. */
  via: "catalog" | "groq" | "name";
  /** Pourquoi son nom seul : Groq ne le connaît pas, quota atteint, réponse illisible. */
  reason?: "unknown" | "quota" | "error";
  /** Ce que Groq a proposé et que la vérification a écarté. */
  rejected: string[];
};

type Options = { apiKey: string; githubToken: string; fetch?: typeof fetch };

const MAX_ALIASES = 8;
const MAX_CONTEXT_TERMS = 12;
const MAX_PACKAGES = 3;
/** Sous ce seuil, un dépôt n'est pas « le » dépôt officiel d'un sujet qu'on veut suivre. */
const MIN_STARS = 100;
const TIMEOUT_MS = 8_000;
/** L'attente la plus longue que Groq peut demander avant qu'on garde le nom seul. */
const MAX_WAIT_SECONDS = 10;

/** Le nom tapé, nettoyé : espaces resserrés, 60 caractères au plus. */
export function cleanTopicName(input: string): string {
  return input.replace(/\s+/g, " ").trim().slice(0, 60);
}

function nameOnly(name: string, reason: PreparedTopic["reason"]): PreparedTopic {
  return { name, aliases: [name], contextTerms: [], radar: "WEB", repo: null, packages: [], feed: null, via: "name", reason, rejected: [] };
}

export async function prepareTopic(input: string, options: Options): Promise<PreparedTopic> {
  const typed = cleanTopicName(input);
  const known = findInCatalog(typed);
  if (known) return { ...known, via: "catalog", rejected: [] };

  const ask = () =>
    chatJson({
      apiKey: options.apiKey,
      model: MODELS.writing,
      ...topicPrompt(typed),
      schema: topicSchema,
      schemaName: "sujet",
      reasoningEffort: "medium",
      maxTokens: 2000,
      fetch: options.fetch,
    });
  let data: AiTopic;
  try {
    data = (
      await ask().catch(async (error: unknown) => {
        // Une réponse illisible : un nouvel essai. La limite par minute (10 requêtes, 8 000
        // tokens) : une attente, si elle est courte, puisque tu attends la réponse.
        if (error instanceof GroqResponseError) return ask();
        if (error instanceof GroqRateLimitError && error.retryAfterSeconds <= MAX_WAIT_SECONDS) {
          await new Promise((resolve) => setTimeout(resolve, error.retryAfterSeconds * 1000));
          return ask();
        }
        throw error;
      })
    ).data;
  } catch (error) {
    if (error instanceof GroqRateLimitError) return nameOnly(typed, "quota");
    if (error instanceof GroqResponseError) return nameOnly(typed, "error");
    throw error;
  }
  if (!data.connu) return nameOnly(typed, "unknown");

  // Groq peut corriger la casse (« langchain » → « LangChain »), pas changer de sujet : le
  // nom vient de sa proposition, ou d'un de ses alias, s'il s'écrit pareil.
  const name = cleanTopicName([data.nom, ...data.alias].find((proposed) => sameSubject(proposed, typed)) ?? typed);
  const aliases = pruneRedundantAliases(cleanTerms([name, ...data.alias], MAX_ALIASES));
  const contextTerms = cleanTerms(data.contexte, MAX_CONTEXT_TERMS);
  const names = [name, ...aliases];
  const rejected: string[] = [];

  const repo = data.depot ? await verifyRepo(data.depot.trim(), names, options) : null;
  if (data.depot && !repo) rejected.push(data.depot.trim());

  const packages: string[] = [];
  for (const pkg of data.paquets.slice(0, MAX_PACKAGES)) {
    const id = `${pkg.ecosysteme}:${pkg.nom.trim()}`;
    if (!packages.includes(id) && (await verifyPackage(pkg.ecosysteme, pkg.nom.trim(), names, options))) packages.push(id);
    else if (!packages.includes(id)) rejected.push(id);
  }

  return { name, aliases, contextTerms, radar: radarOf(data.radar), repo, packages, feed: null, via: "groq", rejected };
}

async function get(url: string, options: Options, headers: Record<string, string> = {}): Promise<Response | null> {
  try {
    return await (options.fetch ?? fetch)(url, {
      headers: { "User-Agent": USER_AGENT, ...headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return null;
  }
}

/** Le dépôt tel que GitHub le nomme aujourd'hui (« facebook/react » est devenu « react/react »), ou null. */
export async function verifyRepo(repo: string, names: string[], options: Options): Promise<string | null> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return null;
  const response = await get(`https://api.github.com/repos/${repo}`, options, {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${options.githubToken}`,
    "X-GitHub-Api-Version": "2022-11-28",
  });
  if (!response?.ok) return null;
  const data = (await response.json().catch(() => null)) as {
    full_name?: string;
    archived?: boolean;
    fork?: boolean;
    stargazers_count?: number;
  } | null;
  if (!data?.full_name || data.archived || data.fork || (data.stargazers_count ?? 0) < MIN_STARS) return null;
  return relatesTo(data.full_name, names) ? data.full_name : null;
}

/** deps.dev (Google, gratuit) connaît la plupart des registres ; Packagist et pub.dev à part. */
const DEPS_DEV_SYSTEMS: Partial<Record<PackageEcosystem, string>> = {
  npm: "npm",
  PyPI: "pypi",
  Go: "go",
  Maven: "maven",
  "crates.io": "cargo",
  NuGet: "nuget",
  RubyGems: "rubygems",
};

function registryUrl(ecosystem: PackageEcosystem, name: string): string | null {
  const system = DEPS_DEV_SYSTEMS[ecosystem];
  if (system) return `https://api.deps.dev/v3/systems/${system}/packages/${encodeURIComponent(name)}`;
  if (ecosystem === "Packagist") return /^[\w.-]+\/[\w.-]+$/.test(name) ? `https://repo.packagist.org/p2/${name}.json` : null;
  if (ecosystem === "Pub") return /^\w+$/.test(name) ? `https://pub.dev/api/packages/${name}` : null;
  return null;
}

/** Vrai si le paquet existe dans son registre et porte le nom du sujet. */
export async function verifyPackage(ecosystem: PackageEcosystem, name: string, names: string[], options: Options): Promise<boolean> {
  if (!name || !relatesTo(name, names)) return false;
  const url = registryUrl(ecosystem, name);
  if (!url) return false;
  const response = await get(url, options);
  // Seule la réponse compte : la fiche d'un paquet peut peser plusieurs mégaoctets.
  await response?.body?.cancel().catch(() => undefined);
  return response?.status === 200;
}
