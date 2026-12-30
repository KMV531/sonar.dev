import "server-only";

import type { PrismaClient, Source } from "@/generated/prisma/client";
import { noiseReason } from "@/server/ranking/noise";
import { type FetchContext, type FetchOutcome, fetchSource } from "@/server/sources";

import { keepRecent, storeItems } from "./store";
import { syncSources } from "./sync";

// Un passage de collecte : toutes les sources des radars et de tes sujets, quelques-unes à
// la fois.
// Une source qui échoue n'arrête pas les autres : elle sera retentée au passage suivant.

/** Sources interrogées en même temps : assez pour finir vite, sans saturer le réseau. */
const CONCURRENCY = 6;
const MAX_ERROR_LENGTH = 500;

export type SourceReport = {
  name: string;
  status: "ok" | "not-modified" | "error";
  fetched: number;
  /** Écartés par le filtre de base : offres d'emploi, demandes d'aide, autre alphabet… */
  noise: number;
  inserted: number;
  pointsUpdated: number;
  error?: string;
  ms: number;
};

type Options = {
  db: PrismaClient;
  githubToken: string;
  now?: Date;
  fetcher?: (source: Pick<Source, "type" | "identifier">, context: FetchContext) => Promise<FetchOutcome>;
};

async function inBatches<T, R>(values: T[], size: number, run: (value: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < values.length; i += size) {
    results.push(...(await Promise.all(values.slice(i, i + size).map(run))));
  }
  return results;
}

export async function collectSources({ db, githubToken, now = new Date(), fetcher = fetchSource }: Options) {
  const sources = await syncSources(db);

  return inBatches(sources, CONCURRENCY, async (source): Promise<SourceReport> => {
    const started = Date.now();
    const report = { name: source.name, fetched: 0, noise: 0, inserted: 0, pointsUpdated: 0 };
    try {
      const outcome = await fetcher(source, { etag: source.etag, githubToken, now, name: source.name });
      if (outcome.status === "not-modified") {
        await db.source.update({
          where: { id: source.id },
          data: { lastFetchedAt: now, errorCount: 0, lastError: null },
        });
        return { ...report, status: "not-modified", ms: Date.now() - started };
      }
      const recent = keepRecent(outcome.items, now);
      const kept = recent.filter((item) => !noiseReason(item, source.kind));
      const stats = await storeItems(db, source.id, kept);
      await db.source.update({
        where: { id: source.id },
        data: { etag: outcome.etag, lastFetchedAt: now, errorCount: 0, lastError: null },
      });
      return {
        ...report,
        ...stats,
        fetched: recent.length,
        noise: recent.length - kept.length,
        status: "ok",
        ms: Date.now() - started,
      };
    } catch (error) {
      const message = (error instanceof Error ? error.message : String(error)).slice(0, MAX_ERROR_LENGTH);
      await db.source.update({
        where: { id: source.id },
        data: { errorCount: { increment: 1 }, lastError: message, lastFetchedAt: now },
      });
      return { ...report, status: "error", error: message, ms: Date.now() - started };
    }
  });
}
