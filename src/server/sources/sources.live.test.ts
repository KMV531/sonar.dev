// @vitest-environment node
// Essai en direct des sources des radars : `npm run sources:check`.
// Jamais lancé par `npm test` : il dépend du réseau et des sites eux-mêmes.
import { config } from "dotenv";
import { afterAll, describe, expect, test } from "vitest";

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
