// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

import { fetchOsv, type OsvVuln, osvItems, parsePackage } from "./osv";

const now = new Date("2026-12-30T12:00:00Z");
const laravel = { ecosystem: "Packagist", name: "laravel/framework" };

const vuln = (id: string, extra: Partial<OsvVuln> = {}): OsvVuln => ({
  id,
  summary: `Laravel: faille ${id}`,
  details: "An **attacker** can bypass validation.",
  aliases: [],
  published: "2026-12-29T09:00:00Z",
  database_specific: { severity: "MODERATE" },
  ...extra,
});

const json = (data: unknown) => new Response(JSON.stringify(data), { headers: { "content-type": "application/json" } });

describe("parsePackage", () => {
  test("l'écosystème avant le premier « : », le nom ensuite, même avec « : » ou « / »", () => {
    expect(parsePackage("npm:next")).toEqual({ ecosystem: "npm", name: "next" });
    expect(parsePackage("Maven:org.jetbrains.kotlin:kotlin-stdlib")).toEqual({
      ecosystem: "Maven",
      name: "org.jetbrains.kotlin:kotlin-stdlib",
    });
    expect(parsePackage("Packagist:laravel/framework")?.name).toBe("laravel/framework");
    expect(parsePackage("next")).toBeNull();
    expect(parsePackage("npm:")).toBeNull();
  });
});

describe("osvItems", () => {
  test("une faille seule garde son titre et pointe vers l'avis GitHub", () => {
    const [item] = osvItems([vuln("GHSA-aaaa-bbbb-cccc", { database_specific: { severity: "HIGH" } })], laravel, now);
    expect(item).toEqual({
      url: "https://github.com/advisories/GHSA-aaaa-bbbb-cccc",
      title: "Laravel: faille GHSA-aaaa-bbbb-cccc",
      excerpt: "Gravité haute. laravel/framework (Packagist). An attacker can bypass validation.",
      publishedAt: new Date("2026-12-29T09:00:00Z"),
      points: null,
    });
  });

  test("une vague coupée par minuit UTC reste un seul article", () => {
    const items = osvItems(
      [vuln("GHSA-0001", { published: "2026-12-03T23:00:40Z" }), vuln("GHSA-0002", { published: "2026-12-04T00:07:19Z" })],
      laravel,
      new Date("2026-12-05T00:00:00Z"),
    );
    expect(items).toHaveLength(1);
    expect(items[0].title).toMatch(/^laravel\/framework : 2 failles publiées/);
  });

  test("les failles d'une même vague font un seul article, la plus grave en tête", () => {
    const items = osvItems(
      [
        vuln("GHSA-0001", { published: "2026-12-29T08:00:00Z" }),
        vuln("GHSA-0002", { published: "2026-12-29T10:00:00Z", database_specific: { severity: "HIGH" } }),
        vuln("GHSA-0003", { published: "2026-12-29T11:00:00Z" }),
        vuln("GHSA-0004", { published: "2026-12-27T11:00:00Z" }),
      ],
      laravel,
      now,
    );
    expect(items).toHaveLength(2);
    const [older, day] = items;
    expect(older.url).toBe("https://github.com/advisories/GHSA-0004");
    expect(day.url).toBe("https://github.com/advisories/GHSA-0002");
    expect(day.title).toBe("laravel/framework : 3 failles publiées, dont « Laravel: faille GHSA-0002 »");
    expect(day.excerpt).toMatch(/^laravel\/framework \(Packagist\), 1 de gravité haute, 2 de gravité moyenne\. /);
    expect(day.publishedAt).toEqual(new Date("2026-12-29T11:00:00Z"));
  });

  test("écarte les failles basses, retirées ou trop anciennes, et les doublons entre bases", () => {
    const items = osvItems(
      [
        vuln("GHSA-low", { database_specific: { severity: "LOW" } }),
        vuln("GHSA-gone", { withdrawn: "2026-12-29T12:00:00Z" }),
        vuln("GHSA-old", { published: "2026-12-01T00:00:00Z" }),
        // La même faille vue par la base Go et par GitHub : une seule, celle de GitHub.
        vuln("GO-2026-7067", { aliases: ["CVE-2026-1", "GHSA-6m9p"], database_specific: undefined, summary: "Go" }),
        vuln("GHSA-6m9p", { aliases: ["CVE-2026-1", "GO-2026-7067"], summary: "GitHub" }),
      ],
      { ecosystem: "Go", name: "github.com/docker/docker" },
      now,
    );
    expect(items.map((item) => [item.title, item.url])).toEqual([["GitHub", "https://github.com/advisories/GHSA-6m9p"]]);
  });

  test("sans avis GitHub, la page d'OSV ; sans gravité, « non précisée »", () => {
    const [item] = osvItems([vuln("GO-2026-7037", { database_specific: undefined })], { ecosystem: "Go", name: "stdlib" }, now);
    expect(item.url).toBe("https://osv.dev/vulnerability/GO-2026-7037");
    expect(item.excerpt).toMatch(/^Gravité non précisée\. stdlib \(Go\)\./);
  });
});

describe("fetchOsv", () => {
  test("lit la liste légère, puis le détail des seules failles récentes et nouvelles", async () => {
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async (url) => {
      if (url.endsWith("/querybatch")) {
        return json({
          results: [
            {
              vulns: [
                { id: "GHSA-new", modified: "2026-12-29T10:00:00Z" },
                { id: "GHSA-seen", modified: "2026-12-29T10:00:00Z" },
                { id: "GHSA-2021", modified: "2025-01-01T00:00:00Z" },
              ],
            },
          ],
        });
      }
      return json(vuln(decodeURIComponent(url.split("/vulns/")[1])));
    });
    const outcome = await fetchOsv("Packagist:laravel/framework", { etag: '["GHSA-seen"]', now, fetch: fetchMock as typeof fetch });
    if (outcome.status !== "ok") throw new Error("attendu ok");
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "https://api.osv.dev/v1/querybatch",
      "https://api.osv.dev/v1/vulns/GHSA-new",
    ]);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      queries: [{ package: { ecosystem: "Packagist", name: "laravel/framework" } }],
    });
    expect(outcome.items.map((item) => item.url)).toEqual(["https://github.com/advisories/GHSA-new"]);
    expect(JSON.parse(outcome.etag ?? "[]")).toEqual(["GHSA-seen", "GHSA-new"]);
  });

  test("rien de nouveau depuis le dernier passage : rien n'est relu", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ results: [{ vulns: [{ id: "GHSA-seen", modified: "2026-12-29T10:00:00Z" }] }] }));
    expect(await fetchOsv("npm:next", { etag: '["GHSA-seen"]', now, fetch: fetchMock })).toEqual({ status: "not-modified" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("une faille déjà vue sous un autre nom ne revient pas", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.endsWith("/querybatch")
        ? json({ results: [{ vulns: [{ id: "GO-2026-7067", modified: "2026-12-29T10:00:00Z" }] }] })
        : json(vuln("GO-2026-7067", { aliases: ["GHSA-6m9p"] })),
    );
    const outcome = await fetchOsv("Go:github.com/docker/docker", { etag: '["GHSA-6m9p"]', now, fetch: fetchMock as typeof fetch });
    if (outcome.status !== "ok") throw new Error("attendu ok");
    expect(outcome.items).toEqual([]);
  });

  test("un identifiant illisible est une erreur de la source", async () => {
    await expect(fetchOsv("next", { now })).rejects.toThrow(/illisible/);
  });
});
