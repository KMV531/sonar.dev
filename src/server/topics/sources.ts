import type { Radar } from "@/generated/prisma/enums";
import { type SourceDefinition, VERSIONS_ONLY } from "@/server/sources";

// Les sources dédiées à un sujet (diagramme 6), déduites de ses champs à chaque passage,
// comme celles des radars le sont de radars.ts : retirer un sujet les arrête, modifier ses
// alias change sa recherche Hacker News. Fonctions pures.

export type TopicForSources = {
  id: string;
  name: string;
  radar: Radar;
  aliases: string[];
  repo: string | null;
  packages: string[];
  feed: string | null;
};

/** Chaque terme coûte une requête Algolia par passage : deux suffisent (« Postgres » et « PostgreSQL »). */
const HN_TERMS_PER_TOPIC = 2;

/** Les termes de la recherche HN : les premiers alias, sans doublon de casse (Algolia l'ignore). */
export function hnTerms(topic: Pick<TopicForSources, "name" | "aliases">): string[] {
  const terms: string[] = [];
  for (const term of [...topic.aliases, topic.name].map((alias) => alias.trim())) {
    if (!term || term.includes("|") || terms.some((kept) => kept.toLowerCase() === term.toLowerCase())) continue;
    terms.push(term);
    if (terms.length === HN_TERMS_PER_TOPIC) break;
  }
  return terms;
}

/**
 * Les versions du dépôt, les failles de chaque paquet, les annonces de version du flux
 * officiel, et une recherche Hacker News. Les trois premières sont officielles : un article
 * qui en vient touche le sujet, sans autre preuve. La recherche HN reste une discussion :
 * son titre doit encore passer la règle du sujet (alias et mot de contexte).
 */
export function topicSources(topic: TopicForSources): SourceDefinition[] {
  const base = { radar: topic.radar, topicId: topic.id };
  const definitions: SourceDefinition[] = [];
  if (topic.repo) {
    definitions.push({ ...base, type: "GITHUB_RELEASES", identifier: topic.repo, name: topic.name, kind: "OFFICIAL" });
  }
  for (const pkg of topic.packages) {
    definitions.push({ ...base, type: "OSV", identifier: pkg, name: `Failles · ${topic.name}`, kind: "OFFICIAL" });
  }
  if (topic.feed) {
    // Seulement ses annonces de version : le flux d'un projet annonce aussi celles des autres.
    definitions.push({ ...base, type: "RSS", identifier: `${topic.feed}${VERSIONS_ONLY}`, name: topic.name, kind: "OFFICIAL" });
  }
  const terms = hnTerms(topic);
  if (terms.length > 0) {
    definitions.push({
      ...base,
      type: "HACKERNEWS",
      identifier: `search:${terms.join("|")}`,
      name: `Hacker News · ${topic.name}`,
      kind: "COMMUNITY",
    });
  }
  return definitions;
}

const keyOf = (source: { type: string; identifier: string }) => `${source.type}:${source.identifier}`;

/**
 * Les sources à collecter : celles des radars, puis celles de tes sujets. Une source déjà
 * dans un radar le reste (le dépôt de Flutter) ; partagée entre deux sujets, elle va au
 * premier.
 */
export function allSourceDefinitions(radar: SourceDefinition[], topics: TopicForSources[]): SourceDefinition[] {
  const byKey = new Map<string, SourceDefinition>();
  for (const definition of [...radar, ...topics.flatMap(topicSources)]) {
    if (!byKey.has(keyOf(definition))) byKey.set(keyOf(definition), definition);
  }
  return [...byKey.values()];
}
