import type { Radar, SourceKind, SourceType } from "@/generated/prisma/enums";

/** Un article tel qu'une source le rend, déjà nettoyé. Jamais le texte entier. */
export type RawItem = {
  /** URL nettoyée (voir canonical-url.ts) : c'est elle qui évite les doublons. */
  url: string;
  title: string;
  /** Quelques phrases au plus, sans HTML. */
  excerpt: string | null;
  publishedAt: Date;
  /** Votes : points Hacker News, score Lobsters, réactions dev.to. Vide ailleurs. */
  points: number | null;
};

/** Ce que rend une source : ses articles, ou « rien de neuf » si le flux n'a pas changé. */
export type FetchOutcome =
  | { status: "ok"; items: RawItem[]; etag: string | null }
  | { status: "not-modified" };

export type FetchContext = {
  /** L'ETag du passage précédent : le serveur répond 304 si rien n'a changé. */
  etag?: string | null;
  githubToken?: string;
  /** Le nom affiché de la source, pour titrer ce qui n'a pas de titre : « Vue.js v3.5.48 ». */
  name?: string;
  /** Remplaçable dans les tests. */
  fetch?: typeof fetch;
  now?: Date;
};

export type Fetcher = (identifier: string, context: FetchContext) => Promise<FetchOutcome>;

/** Une source des radars (radars.ts), ou dédiée à un de tes sujets (server/topics/sources.ts). */
export type SourceDefinition = {
  type: SourceType;
  /** L'URL du flux, « owner/repo », la requête… selon le type. */
  identifier: string;
  /** Le nom affiché dans le brief. */
  name: string;
  radar: Radar;
  kind: SourceKind;
  /** Le sujet qui l'a fait ajouter. Vide pour une source des radars. */
  topicId?: string | null;
};
