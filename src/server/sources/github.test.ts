// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

import { fetchGithubAdvisories, fetchGithubReleases, isMainRelease } from "./github";
import { fetchSource, RADAR_SOURCES, TRUST_BY_KIND } from "./index";

const json = (data: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { headers: { "content-type": "application/json", ...headers } });

const release = (tag: string, extra: Partial<Record<string, unknown>> = {}) => ({
  tag_name: tag,
  name: tag,
  html_url: `https://github.com/flutter/flutter/releases/tag/${tag}`,
  body: "## Notes\n- **Fix** crash",
  draft: false,
  prerelease: false,
  published_at: "2026-12-18T10:00:00Z",
  ...extra,
});

describe("fetchGithubReleases", () => {
  test("garde les versions publiées, sans brouillons ni préversions", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json(
        [
          release("3.38.5"),
          release("3.39.0-0.1.pre"),
          release("v4.0.0-canary.3"),
          release("4.0.0-rc.1"),
          release("3.40.0", { prerelease: true }),
          release("3.41.0", { draft: true }),
        ],
        { etag: '"r1"' },
      ),
    );
    const outcome = await fetchGithubReleases("flutter/flutter", { githubToken: "github_pat_test", fetch: fetchMock });
    if (outcome.status !== "ok") throw new Error("attendu ok");
    expect(outcome.items.map((i) => i.title)).toEqual(["flutter 3.38.5"]);
    expect(outcome.items[0].excerpt).toBe("Notes Fix crash");
    expect(outcome.etag).toBe('"r1"');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer github_pat_test");
  });

  test("sans version stable dans l'API, lit les tags du flux releases.atom", async () => {
    const atom = `<feed xmlns="http://www.w3.org/2005/Atom">
      <entry><title>3.52.0-0.2.pre</title><link rel="alternate" href="https://github.com/flutter/flutter/releases/tag/3.52.0-0.2.pre"/><updated>2026-12-18T23:50:26Z</updated></entry>
      <entry><title>Update CHANGELOG for Flutter 3.50.4 release (#199020)</title><link rel="alternate" href="https://github.com/flutter/flutter/releases/tag/3.50.4"/><updated>2026-12-11T21:13:33Z</updated></entry>
    </feed>`;
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json([release("3.19.0-0.1.pre", { prerelease: true })]))
      .mockResolvedValueOnce(new Response(atom));
    const outcome = await fetchGithubReleases("flutter/flutter", { githubToken: "github_pat_test", fetch: fetchMock });
    if (outcome.status !== "ok") throw new Error("attendu ok");
    expect(fetchMock.mock.calls[1][0]).toBe("https://github.com/flutter/flutter/releases.atom");
    expect(outcome.items).toEqual([
      {
        url: "https://github.com/flutter/flutter/releases/tag/3.50.4",
        title: "flutter 3.50.4",
        excerpt: null,
        publishedAt: new Date("2026-12-11T21:13:33Z"),
        points: null,
      },
    ]);
  });

  test("le titre commence par le nom de la source, et 50 versions sont lues", async () => {
    const vue = (tag: string) => release(tag, { html_url: `https://github.com/vuejs/core/releases/tag/${tag}` });
    const fetchMock = vi.fn().mockResolvedValue(json([vue("v3.5.48"), vue("compiler-sfc@3.5.48")]));
    const outcome = await fetchGithubReleases("vuejs/core", { githubToken: "github_pat_test", name: "Vue.js", fetch: fetchMock });
    if (outcome.status !== "ok") throw new Error("attendu ok");
    expect(outcome.items.map((i) => i.title)).toEqual(["Vue.js v3.5.48"]);
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.github.com/repos/vuejs/core/releases?per_page=50");
  });

  test("seulement les versions du projet lui-même, pas de ses petits paquets", () => {
    for (const [tag, repo] of [
      ["v16.5.3", "vercel/next.js"],
      ["1.101.0", "rust-lang/rust"],
      ["svelte@5.64.0", "sveltejs/svelte"],
      ["astro@7.5.5", "withastro/astro"],
      ["bun-v1.5.0", "oven-sh/bun"],
      ["php-8.6.1", "php/php-src"],
      ["go1.27.5", "golang/go"],
      ["swift-6.4.4-RELEASE", "swiftlang/swift"],
      ["2026-07-28", "modelcontextprotocol/modelcontextprotocol"],
    ]) {
      expect(isMainRelease(tag, repo), tag).toBe(true);
    }
    for (const [tag, repo] of [
      ["@astrojs/runtime@0.1.7", "withastro/astro"],
      ["plugin-legacy@8.2.7", "vitejs/vite"],
      ["vscode-typescript/v1.1.0", "microsoft/TypeScript"],
      ["vsix-22.3.0", "angular/angular"],
      ["@hono/aws-lambda@1.0.5", "honojs/hono"],
      ["jest-expo@59.0.3", "expo/expo"],
    ]) {
      expect(isMainRelease(tag, repo), tag).toBe(false);
    }
  });

  test("les préversions de Python et de PostgreSQL sont écartées", async () => {
    const atom = `<feed xmlns="http://www.w3.org/2005/Atom">
      <entry><title>t</title><link rel="alternate" href="https://github.com/python/cpython/releases/tag/v3.16.0a3"/><updated>2026-12-20T10:00:00Z</updated></entry>
      <entry><title>t</title><link rel="alternate" href="https://github.com/python/cpython/releases/tag/v3.15.0rc1"/><updated>2026-12-19T10:00:00Z</updated></entry>
      <entry><title>t</title><link rel="alternate" href="https://github.com/python/cpython/releases/tag/v3.15.3"/><updated>2026-12-18T10:00:00Z</updated></entry>
    </feed>`;
    const fetchMock = vi.fn().mockResolvedValueOnce(json([])).mockResolvedValueOnce(new Response(atom));
    const outcome = await fetchGithubReleases("python/cpython", { githubToken: "github_pat_test", name: "Python", fetch: fetchMock });
    if (outcome.status !== "ok") throw new Error("attendu ok");
    expect(outcome.items.map((i) => i.title)).toEqual(["Python v3.15.3"]);
  });

  test("refuse de partir sans jeton", async () => {
    await expect(fetchGithubReleases("flutter/flutter", {})).rejects.toThrow(/GITHUB_TOKEN/);
  });
});

describe("fetchGithubAdvisories", () => {
  test("une requête par gravité, seulement les écosystèmes web, mobile et IA", async () => {
    const advisory = (id: string, ecosystem: string) => ({
      ghsa_id: id,
      summary: `Faille ${id}`,
      description: "RCE in **parser**",
      severity: "critical",
      html_url: `https://github.com/advisories/${id}`,
      published_at: "2026-12-22T10:00:00Z",
      vulnerabilities: [{ package: { ecosystem, name: "lib" } }],
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json([advisory("GHSA-1", "npm"), advisory("GHSA-2", "rubygems")]))
      .mockResolvedValueOnce(json([advisory("GHSA-3", "composer")]));
    const outcome = await fetchGithubAdvisories("critical,high", { githubToken: "github_pat_test", fetch: fetchMock });
    if (outcome.status !== "ok") throw new Error("attendu ok");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new URL(fetchMock.mock.calls[1][0]).searchParams.get("severity")).toBe("high");
    expect(outcome.items.map((i) => i.title)).toEqual(["Faille GHSA-1", "Faille GHSA-3"]);
    expect(outcome.items[0].excerpt).toBe("Gravité critical. lib (npm). RCE in parser");
  });
});

describe("les radars", () => {
  test("34 sources : 14 Web, 9 Mobile, 11 IA, sans doublon", () => {
    const byRadar = Object.groupBy(RADAR_SOURCES, (s) => s.radar);
    expect(RADAR_SOURCES).toHaveLength(34);
    expect([byRadar.WEB?.length, byRadar.MOBILE?.length, byRadar.AI?.length]).toEqual([14, 9, 11]);
    const keys = new Set(RADAR_SOURCES.map((s) => `${s.type}:${s.identifier}`));
    expect(keys.size).toBe(34);
  });

  test("chaque type de source a son collecteur, et chaque genre sa confiance", async () => {
    for (const source of RADAR_SOURCES) {
      expect(TRUST_BY_KIND[source.kind]).toBeGreaterThan(0);
    }
    await expect(fetchSource({ type: "REDDIT", identifier: "r/webdev" })).rejects.toThrow(/Aucun collecteur/);
  });
});
