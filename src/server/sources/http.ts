import type { FetchContext } from "./types";

// Les requêtes de toutes les sources passent par ici : même identité, même délai maximum,
// même gestion de l'ETag.

export const USER_AGENT = "sonar/0.1 (veille technologique personnelle)";
export const TIMEOUT_MS = 10_000;

export class SourceFetchError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "SourceFetchError";
  }
}

type Fetched = { status: "ok"; body: string; etag: string | null } | { status: "not-modified" };

export async function getText(
  url: string,
  context: FetchContext,
  headers: Record<string, string> = {},
): Promise<Fetched> {
  const doFetch = context.fetch ?? fetch;
  const response = await doFetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      ...(context.etag ? { "If-None-Match": context.etag } : {}),
      ...headers,
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 304) return { status: "not-modified" };
  if (!response.ok) {
    throw new SourceFetchError(`HTTP ${response.status} sur ${new URL(url).host}`, response.status);
  }
  return { status: "ok", body: await response.text(), etag: response.headers.get("etag") };
}

/** Une requête POST en JSON (l'API OSV). Pas d'ETag : la réponse change avec la question. */
export async function postJson<T>(url: string, body: unknown, context: FetchContext): Promise<T> {
  const doFetch = context.fetch ?? fetch;
  const response = await doFetch(url, {
    method: "POST",
    headers: { "User-Agent": USER_AGENT, Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new SourceFetchError(`HTTP ${response.status} sur ${new URL(url).host}`, response.status);
  }
  try {
    return (await response.json()) as T;
  } catch {
    throw new SourceFetchError(`Réponse non JSON sur ${new URL(url).host}`);
  }
}

export async function getJson<T>(
  url: string,
  context: FetchContext,
  headers: Record<string, string> = {},
): Promise<{ status: "ok"; data: T; etag: string | null } | { status: "not-modified" }> {
  const fetched = await getText(url, context, { Accept: "application/json", ...headers });
  if (fetched.status === "not-modified") return fetched;
  try {
    return { status: "ok", data: JSON.parse(fetched.body) as T, etag: fetched.etag };
  } catch {
    throw new SourceFetchError(`Réponse non JSON sur ${new URL(url).host}`);
  }
}
