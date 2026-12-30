// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

import { fetchDevto, fetchHackerNews, fetchLobsters, titleMatcher } from "./community";

const json = (data: unknown) => new Response(JSON.stringify(data), { headers: { "content-type": "application/json" } });

describe("fetchHackerNews", () => {
  test("page d'accueil : votes, et lien vers la discussion pour un Ask HN", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json({
        hits: [
          { objectID: "1", title: "Next.js 17", url: "https://nextjs.org/blog/next-17", points: 412, created_at: "2026-12-25T08:00:00Z" },
          { objectID: "2", title: "Ask HN: Which stack?", url: null, points: 12, created_at: "2026-12-25T09:00:00Z", story_text: "<p>Hello</p>" },
        ],
      }),
    );
    const outcome = await fetchHackerNews("front_page", { fetch: fetchMock });
    if (outcome.status !== "ok") throw new Error("attendu ok");
    expect(outcome.items[0]).toMatchObject({ url: "https://nextjs.org/blog/next-17", points: 412 });
    expect(outcome.items[1]).toMatchObject({ url: "https://news.ycombinator.com/item?id=2", excerpt: "Hello" });
  });

  test("recherche : un appel par terme, sur 48 h, résultats fusionnés sans doublon", async () => {
    const hit = { objectID: "9", title: "GPT and Claude compared", url: "https://x.dev/a", points: 50, created_at: "2026-12-25T08:00:00Z" };
    const fetchMock = vi.fn().mockImplementation(async () => json({ hits: [hit] }));
    const now = new Date("2026-12-25T12:00:00Z");
    const outcome = await fetchHackerNews("search:GPT|Claude", { fetch: fetchMock, now });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstUrl = new URL(fetchMock.mock.calls[0][0]);
    expect(firstUrl.searchParams.get("query")).toBe("GPT");
    expect(firstUrl.searchParams.get("restrictSearchableAttributes")).toBe("title");
    expect(firstUrl.searchParams.get("numericFilters")).toBe(`created_at_i>${now.getTime() / 1000 - 48 * 3600}`);
    expect(outcome.status === "ok" && outcome.items).toHaveLength(1);
  });

  test("recherche : ne garde que les titres qui contiennent un terme en entier", async () => {
    const hits = [
      { objectID: "1", title: "New iOS 27 beta for developers", url: "https://a.dev/1", points: 40, created_at: "2026-12-25T08:00:00Z" },
      { objectID: "2", title: "macOS Tahoe review", url: "https://a.dev/2", points: 80, created_at: "2026-12-25T08:00:00Z" },
      { objectID: "3", title: "Windows 3.1 source code from OS/2 leaked", url: "https://a.dev/3", points: 156, created_at: "2026-12-25T08:00:00Z" },
      { objectID: "4", title: "Changes to the App Store rules", url: "https://a.dev/4", points: 12, created_at: "2026-12-25T08:00:00Z" },
    ];
    const fetchMock = vi.fn().mockImplementation(async () => json({ hits }));
    const outcome = await fetchHackerNews("search:iOS|App Store", { fetch: fetchMock, now: new Date("2026-12-25T12:00:00Z") });
    if (outcome.status !== "ok") throw new Error("attendu ok");
    expect(outcome.items.map((item) => item.url)).toEqual(["https://a.dev/1", "https://a.dev/4"]);
  });

  test("titleMatcher : le terme en entier, au pluriel près, sans tenir compte de la casse", () => {
    const matcher = titleMatcher(["LLM", "React Native"]);
    expect(matcher.test("Why LLMs hallucinate")).toBe(true);
    expect(matcher.test("react   native 0.80 is out")).toBe(true);
    expect(matcher.test("LLMOps for beginners")).toBe(false);
  });

  test("recherche : un terme lent est sauté, les autres donnent leurs articles", async () => {
    const timeout = new DOMException("The operation was aborted due to timeout", "TimeoutError");
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      const query = new URL(url).searchParams.get("query");
      if (query === "GPT") throw timeout;
      return json({ hits: [{ objectID: query, title: `${query} news`, url: `https://x.dev/${query}`, points: 40, created_at: "2026-12-25T08:00:00Z" }] });
    });
    const outcome = await fetchHackerNews("search:GPT|Claude|Gemini", { fetch: fetchMock, now: new Date("2026-12-25T12:00:00Z") });
    if (outcome.status !== "ok") throw new Error("attendu ok");
    expect(outcome.items.map((item) => item.url)).toEqual(["https://x.dev/Claude", "https://x.dev/Gemini"]);
  });

  test("recherche : la source n'échoue que si tous ses termes échouent", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new DOMException("The operation was aborted due to timeout", "TimeoutError"));
    await expect(fetchHackerNews("search:GPT|Claude", { fetch: fetchMock, now: new Date("2026-12-25T12:00:00Z") })).rejects.toThrow(/timeout/);
  });

  test("refuse un identifiant inconnu", async () => {
    await expect(fetchHackerNews("nimporte", {})).rejects.toThrow(/inconnu/);
  });
});

describe("fetchLobsters et fetchDevto", () => {
  test("Lobsters : un post sans lien pointe vers sa discussion", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json([{ title: "Texte seul", url: "", comments_url: "https://lobste.rs/s/abc", score: 30, created_at: "2026-12-25T08:00:00Z" }]),
    );
    const outcome = await fetchLobsters("hottest", { fetch: fetchMock });
    expect(outcome.status === "ok" && outcome.items[0]).toMatchObject({ url: "https://lobste.rs/s/abc", points: 30 });
  });

  test("dev.to : les réactions servent de votes", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json([{ title: "Article", url: "https://dev.to/a/b", description: "Desc", published_at: "2026-12-24T08:00:00Z", public_reactions_count: 140 }]),
    );
    const outcome = await fetchDevto("top=7", { fetch: fetchMock });
    expect(fetchMock.mock.calls[0][0]).toBe("https://dev.to/api/articles?top=7&per_page=30");
    expect(outcome.status === "ok" && outcome.items[0]).toMatchObject({ points: 140, excerpt: "Desc" });
  });
});
