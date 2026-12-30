// @vitest-environment node
// Essai en direct des sources des radars, et des sources officielles des sujets du
// catalogue : `npm run sources:check`.
// Jamais lancé par `npm test` : il dépend du réseau et des sites eux-mêmes.
import { config } from "dotenv";
import { afterAll, describe, expect, test } from "vitest";

import { CATALOG } from "@/server/topics/catalog";
import { topicSources } from "@/server/topics/sources";

import { fetchSource, RADAR_SOURCES } from "./index";

config({ quiet: true });
const githubToken = process.env.GITHUB_TOKEN;
const report: string[] = [];

describe("les sources des radars répondent", () => {
  test.each(RADAR_SOURCES)("$radar · $name", async (source) => {
    const outcome = await fetchSource(source, { githubToken });
    expect(outcome.status).toBe("ok");
    if (outcome.status !== "ok") return;
    const newest = outcome.items.reduce<Date | null>(
      (latest, item) => (!latest || item.publishedAt > latest ? item.publishedAt : latest),
      null,
    );
    const voted = outcome.items.filter((item) => item.points !== null).length;
    report.push(
      `${source.radar.padEnd(6)} ${String(outcome.items.length).padStart(3)} articles  dernier ${newest?.toISOString().slice(0, 10) ?? "—"}  ${voted ? `${voted} avec votes  ` : ""}${source.name}`,
    );
    expect(outcome.items.length).toBeGreaterThan(0);
    for (const item of outcome.items) {
      expect(item.url).toMatch(/^https?:\/\//);
      expect(item.title.length).toBeGreaterThan(0);
    }
  });

  afterAll(() => {
    console.log(`\n${report.sort().join("\n")}\n`);
  });
});

// Les versions, les failles et les flux. Les recherches HN des sujets marchent comme celles
// des radars ; une source partagée avec un radar (le dépôt de Flutter) est déjà testée plus haut.
const radarKeys = new Set(RADAR_SOURCES.map((source) => `${source.type}:${source.identifier}`));
const TOPIC_SOURCES = CATALOG.flatMap((entry) => topicSources({ id: entry.name, ...entry })).filter(
  (source) => source.kind === "OFFICIAL" && !radarKeys.has(`${source.type}:${source.identifier}`),
);
const topicReport: string[] = [];

describe("les sources officielles des sujets du catalogue répondent", () => {
  test.each(TOPIC_SOURCES)("$type · $identifier", async (source) => {
    const outcome = await fetchSource(source, { githubToken, name: source.name });
    expect(outcome.status).toBe("ok");
    if (outcome.status !== "ok") return;
    const first = outcome.items[0];
    topicReport.push(
      `${source.type.padEnd(15)} ${String(outcome.items.length).padStart(3)}  ${source.identifier.padEnd(42)} ${first ? `${first.publishedAt.toISOString().slice(0, 10)} ${first.title.slice(0, 70)}` : "—"}`,
    );
    // Une faille n'est rendue que si elle date de moins de 7 jours, une annonce de version
    // que si elle est parmi les derniers articles du flux : souvent aucune des deux.
    if (source.type !== "OSV" && source.type !== "RSS") expect(outcome.items.length).toBeGreaterThan(0);
    for (const item of outcome.items) expect(item.url).toMatch(/^https?:\/\//);
  });

  afterAll(() => {
    console.log(`\n${topicReport.sort().join("\n")}\n`);
  });
});
