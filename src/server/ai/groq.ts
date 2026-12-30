import "server-only";

import { z } from "zod";

// Le seul fichier qui parle à Groq (API compatible OpenAI), avec un simple fetch.
// Offre gratuite, par modèle : 10 requêtes par minute, 100 par jour, 8 000 tokens par
// minute, 200 000 par jour (relevé sur le compte le 30 décembre 2026).

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const TIMEOUT_MS = 60_000;

export const MODELS = {
  /** La note des histoires, par lots. */
  notes: "openai/gpt-oss-20b",
  /** Les cartes et les détails (étapes 2.2 et 2.3). */
  writing: "openai/gpt-oss-120b",
} as const;

/** 429 : quota atteint. `retryAfterSeconds` vient de l'en-tête retry-after. */
export class GroqRateLimitError extends Error {
  constructor(readonly retryAfterSeconds: number) {
    super(`Quota Groq atteint, réessayer dans ${retryAfterSeconds} s`);
    this.name = "GroqRateLimitError";
  }
}

/** Une réponse inutilisable : erreur HTTP, JSON illisible ou hors du schéma. */
export class GroqResponseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GroqResponseError";
  }
}

export type GroqUsage = { promptTokens: number; completionTokens: number };

type ChatJsonOptions<T extends z.ZodType> = {
  apiKey: string;
  model: string;
  system: string;
  user: string;
  /** Le schéma de la réponse : envoyé à Groq en mode strict, puis revérifié ici. */
  schema: T;
  schemaName: string;
  maxTokens?: number;
  /** Le raisonnement de gpt-oss compte dans les tokens : « low » par défaut. */
  reasoningEffort?: "low" | "medium" | "high";
  fetch?: typeof fetch;
};

/**
 * Une question, une réponse JSON conforme au schéma. Le mode strict de Groq contraint la
 * génération ; zod revérifie quand même, la doc de Groq signalant des écarts.
 */
export async function chatJson<T extends z.ZodType>({
  apiKey,
  model,
  system,
  user,
  schema,
  schemaName,
  maxTokens = 4096,
  reasoningEffort = "low",
  fetch: fetchFn = fetch,
}: ChatJsonOptions<T>): Promise<{ data: z.infer<T>; usage: GroqUsage }> {
  const jsonSchema = z.toJSONSchema(schema) as Record<string, unknown>;
  // Le mot-clé $schema n'apporte rien à Groq.
  delete jsonSchema.$schema;
  const response = await fetchFn(GROQ_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      response_format: { type: "json_schema", json_schema: { name: schemaName, strict: true, schema: jsonSchema } },
      reasoning_effort: reasoningEffort,
      include_reasoning: false,
      temperature: 0.2,
      max_completion_tokens: maxTokens,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (response.status === 429) {
    throw new GroqRateLimitError(Number(response.headers.get("retry-after")) || 60);
  }
  if (!response.ok) {
    throw new GroqResponseError(`Groq a répondu ${response.status} : ${(await response.text()).slice(0, 300)}`);
  }

  const body = (await response.json()) as {
    choices?: { message?: { content?: string | null } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const content = body.choices?.[0]?.message?.content ?? "";
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new GroqResponseError(`JSON illisible : ${content.slice(0, 200)}`);
  }
  const result = schema.safeParse(parsed);
  if (!result.success) {
    throw new GroqResponseError(`Réponse hors du schéma : ${result.error.issues[0]?.message ?? "?"}`);
  }
  return {
    data: result.data,
    usage: { promptTokens: body.usage?.prompt_tokens ?? 0, completionTokens: body.usage?.completion_tokens ?? 0 },
  };
}
