// @vitest-environment node
import { describe, expect, test } from "vitest";

import { CLUSTER_WINDOW_HOURS, clusterItems, similarity, trigrams } from "./cluster";
import { hasMatured } from "./maturation";
import { noiseReason } from "./noise";
import { freshness, importanceOf, releaseLevel, sourcesTerm, storyScore, votesTerm } from "./score";
import { rankStory, type StoryItem } from "./story";

const HOUR_MS = 60 * 60 * 1000;
const now = new Date("2026-12-30T12:00:00Z");
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * HOUR_MS);

describe("noiseReason (le filtre de base)", () => {
  const community = (title: string, excerpt: string | null = null) => noiseReason({ title, excerpt }, "COMMUNITY");

  test("laisse passer l'actualité", () => {
    expect(community("Announcing Rust 1.101.0")).toBeNull();
    expect(community("Ask HN: Does Anthropic use opted-out Claude traces to build RL environments?")).toBeNull();
    expect(community("Bun 1.5")).toBeNull();
  });

  test("écarte les offres d'emploi", () => {
    expect(community("Ask HN: Who is hiring? (December 2026)")).toBe("job");
    expect(community("[HIRING] Senior React developer, remote")).toBe("job");
  });

  test("écarte les demandes d'aide", () => {
    expect(community("Ask HN: How do I get back into an IT job after a 3-year hiatus?")).toBe("help");
    expect(community("Ask HN: Help Me Switch from Claude")).toBe("help");
    expect(community("Comment faire un formulaire en React ?")).toBe("help");
  });

  test("écarte un autre alphabet et les titres d'un mot", () => {
    expect(community("新しいフレームワークの紹介とその使い方")).toBe("language");
    expect(community("Untitled")).toBe("too-short");
  });

  test("ne filtre jamais une source officielle", () => {
    expect(noiseReason({ title: "flutter", excerpt: null }, "OFFICIAL")).toBeNull();
  });
});

describe("similarity (comme pg_trgm)", () => {
  test("donne la valeur de la doc de PostgreSQL", () => {
    // SELECT similarity('word', 'two words') : 4 trigrammes communs sur 11.
    expect(similarity(trigrams("word"), trigrams("two words"))).toBeCloseTo(4 / 11, 6);
  });

  test("ignore la casse et la ponctuation", () => {
    expect(similarity(trigrams("Next.js 17 is out!"), trigrams("next js 17 is out"))).toBe(1);
  });

  test("un texte vide ne ressemble à rien", () => {
    expect(similarity(trigrams(""), trigrams("anything"))).toBe(0);
  });
});

describe("clusterItems (le regroupement)", () => {
  let counter = 0;
  const newId = () => `new-${++counter}`;
  const item = (id: string, title: string, url: string, hours: number) =>
    ({ id, title, url, publishedAt: hoursAgo(hours), radar: "WEB" }) as const;

  test("la même URL rejoint la même histoire, même écrite autrement", () => {
    counter = 0;
    const result = clusterItems(
      [item("a", "Hacker News title", "https://www.example.com/post?x=1", 2)],
      [{ id: "s1", firstSeenAt: hoursAgo(3), urls: ["https://example.com/post?x=1"], titles: ["Official title"] }],
      newId,
    );
    expect(result.assignments).toEqual([{ itemId: "a", storyId: "s1" }]);
    expect(result.created).toEqual([]);
  });

  test("des titres proches se regroupent, y compris dans le même passage", () => {
    counter = 0;
    const result = clusterItems(
      [
        item("a", "OpenAI releases GPT-6 with a new reasoning mode", "https://a.com/1", 5),
        item("b", "OpenAI releases GPT-6, with a new reasoning mode", "https://b.com/2", 4),
        item("c", "A completely different story about CSS", "https://c.com/3", 3),
      ],
      [],
      newId,
    );
    expect(result.created.map((story) => story.id)).toEqual(["new-1", "new-2"]);
    expect(result.assignments).toEqual([
      { itemId: "a", storyId: "new-1" },
      { itemId: "b", storyId: "new-1" },
      { itemId: "c", storyId: "new-2" },
    ]);
  });

  test("au-delà de 72 h, un titre identique ouvre une nouvelle histoire", () => {
    counter = 0;
    const result = clusterItems(
      [item("a", "This week in React", "https://a.com/new", 1)],
      [{ id: "s1", firstSeenAt: hoursAgo(CLUSTER_WINDOW_HOURS + 2), urls: [], titles: ["This week in React"] }],
      newId,
    );
    expect(result.assignments).toEqual([{ itemId: "a", storyId: "new-1" }]);
  });
});

describe("hasMatured (la maturation)", () => {
  test("une discussion attend son seuil de votes", () => {
    expect(hasMatured([{ sourceType: "HACKERNEWS", points: 29 }])).toBe(false);
    expect(hasMatured([{ sourceType: "HACKERNEWS", points: 30 }])).toBe(true);
    expect(hasMatured([{ sourceType: "LOBSTERS", points: 10 }])).toBe(true);
    expect(hasMatured([{ sourceType: "DEVTO", points: 19 }])).toBe(false);
  });

  test("une source officielle ou un blog passe tout de suite", () => {
    expect(hasMatured([{ sourceType: "RSS", points: null }])).toBe(true);
    expect(hasMatured([{ sourceType: "HACKERNEWS", points: 2 }, { sourceType: "GITHUB_RELEASES", points: null }])).toBe(true);
  });
});

describe("le score du diagramme 2", () => {
  test("les termes", () => {
    expect(freshness(48, 48)).toBeCloseTo(0.5);
    expect(freshness(-3, 48)).toBe(1);
    expect(votesTerm(1000)).toBe(1);
    expect(votesTerm(null)).toBe(0);
    expect(sourcesTerm(1)).toBe(0);
    expect(sourcesTerm(4)).toBe(1);
  });

  test("sans votes ni autres sources, une histoire plafonne à 0,6", () => {
    expect(storyScore({ importance: 1, trust: 1, freshness: 1, votes: 0, sources: 0, touchesTopic: false })).toBeCloseTo(0.6);
    expect(storyScore({ importance: 1, trust: 1, freshness: 1, votes: 1, sources: 1, touchesTopic: true })).toBe(1);
  });

  test("le niveau d'une version", () => {
    expect(releaseLevel("Next.js 17.0.0")).toBe("major");
    expect(releaseLevel("flutter 3.0")).toBe("major");
    expect(releaseLevel("Rust 1.101.0")).toBe("minor");
    expect(releaseLevel("Bun 1.5")).toBe("minor");
    expect(releaseLevel("flutter 3.50.4")).toBe("patch");
    expect(releaseLevel("No version here")).toBeNull();
  });

  test("l'importance : la note de l'IA si elle existe, sinon provisoire", () => {
    const base = { title: "x", novelty: null, depth: null } as const;
    expect(importanceOf({ ...base, type: null, importance: null })).toBe(1);
    expect(importanceOf({ ...base, type: "VULNERABILITY", importance: null })).toBe(0.5);
    expect(importanceOf({ ...base, type: "RELEASE", title: "flutter 3.50.4", importance: null })).toBe(0.4);
    expect(importanceOf({ ...base, type: null, importance: 3, novelty: "REPEAT", depth: "MARKETING" })).toBeCloseTo(0.15);
  });
});

describe("rankStory", () => {
  const source = (extra: Partial<StoryItem["source"]>): StoryItem["source"] => ({
    id: "src",
    type: "RSS",
    kind: "OFFICIAL",
    radar: "WEB",
    trust: 1,
    identifier: "feed",
    ...extra,
  });
  const fresh = { stage: "MATURING", type: null, importance: null, novelty: null, depth: null, aiRadar: null } as const;

  test("une discussion sans assez de votes reste en maturation, sans score", () => {
    const ranked = rankStory(
      [{ title: "Something", publishedAt: hoursAgo(1), points: 4, source: source({ type: "HACKERNEWS", kind: "COMMUNITY", trust: 0.7 }) }],
      fresh,
      now,
    );
    expect(ranked.stage).toBe("MATURING");
    expect(ranked.score).toBeNull();
  });

  test("un billet officiel discuté sur HN : deux sources, les votes de HN, le titre officiel", () => {
    const ranked = rankStory(
      [
        { title: "HN title", publishedAt: hoursAgo(2), points: 100, source: source({ id: "hn", type: "HACKERNEWS", kind: "COMMUNITY", trust: 0.7, identifier: "front_page" }) },
        { title: "Official title", publishedAt: hoursAgo(3), points: null, source: source({ id: "blog", radar: "AI" }) },
      ],
      fresh,
      now,
    );
    expect(ranked).toMatchObject({ title: "Official title", radar: "AI", sourcesCount: 2, stage: "SCORED" });
    const expected = 1 * 1 * freshness(3, 48) * (0.6 + 0.2 * votesTerm(100) + 0.2 * sourcesTerm(2));
    expect(ranked.score).toBeCloseTo(expected, 6);
  });

  test("la une et une recherche HN ne font qu'une source", () => {
    const hn = (id: string, identifier: string, radar: "WEB" | "AI") => ({
      title: "Same story",
      publishedAt: hoursAgo(1),
      points: 50,
      source: source({ id, type: "HACKERNEWS", kind: "COMMUNITY", trust: 0.7, identifier, radar }),
    });
    const ranked = rankStory([hn("front", "front_page", "WEB"), hn("ai", "search:LLM", "AI")], fresh, now);
    expect(ranked.sourcesCount).toBe(1);
    expect(ranked.radar).toBe("AI");
  });

  test("vue seulement à la une de HN : le radar lu par l'IA l'emporte", () => {
    const front = { title: "New LLM", publishedAt: hoursAgo(1), points: 300, source: source({ type: "HACKERNEWS", kind: "COMMUNITY", trust: 0.7, identifier: "front_page" }) };
    expect(rankStory([front], fresh, now).radar).toBe("WEB");
    expect(rankStory([front], { ...fresh, aiRadar: "AI" }, now).radar).toBe("AI");
    const official = { ...front, source: source({ radar: "MOBILE" }) };
    expect(rankStory([front, official], { ...fresh, aiRadar: "AI" }, now).radar).toBe("MOBILE");
  });

  test("toucher un de tes sujets donne +0,15", () => {
    const official = [{ title: "PHP 9", publishedAt: hoursAgo(0), points: null, source: source({}) }];
    const without = rankStory(official, { ...fresh, stage: "SCORED" }, now).score ?? 0;
    const withTopic = rankStory(official, { ...fresh, stage: "SCORED" }, now, { touchesTopic: true }).score ?? 0;
    expect(withTopic - without).toBeCloseTo(0.15, 6);
  });

  test("une version GitHub vieillit en 14 jours, et une histoire notée ne revient pas en maturation", () => {
    const ranked = rankStory(
      [{ title: "flutter 3.50.4", publishedAt: hoursAgo(14 * 24), points: null, source: source({ type: "GITHUB_RELEASES", radar: "MOBILE" }) }],
      { ...fresh, stage: "SCORED" },
      now,
    );
    expect(ranked.type).toBe("RELEASE");
    expect(ranked.score).toBeCloseTo(0.4 * 0.5 * 0.6, 6);
  });
});
