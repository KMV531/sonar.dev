// @vitest-environment node
import { describe, expect, test } from "vitest";

import { formatCount, plural, timeAgo } from "@/lib/format";
import { EXTRA_SCORE, selectBrief } from "@/server/ranking/brief";

import { briefHref, readBriefParams, toStoryView } from "./view";

const now = new Date("2026-12-30T12:00:00Z");
const story = (id: string, radar: "WEB" | "MOBILE" | "AI", score: number, touchesTopic = false) => ({ id, radar, score, touchesTopic });
const allRadars = ["WEB", "MOBILE", "AI"] as ("WEB" | "MOBILE" | "AI")[];

describe("selectBrief (les règles du diagramme 2)", () => {
  test("au moins 2 par radar, même avec un score plus bas", () => {
    const candidates = [
      ...Array.from({ length: 20 }, (_, i) => story(`web${i}`, "WEB", 0.6 - i * 0.001)),
      story("m1", "MOBILE", 0.2),
      story("m2", "MOBILE", 0.1),
      story("m3", "MOBILE", 0.05),
    ];
    const ids = selectBrief(candidates, { size: "NORMAL", radars: allRadars }).map((s) => s.id);
    expect(ids).toContain("m1");
    expect(ids).toContain("m2");
    expect(ids).not.toContain("m3");
    expect(ids).toHaveLength(15);
  });

  test("au-delà du minimum, seulement les bons scores", () => {
    const candidates = Array.from({ length: 20 }, (_, i) => story(`s${i}`, "WEB", i < 12 ? EXTRA_SCORE + 0.1 : 0.2));
    expect(selectBrief(candidates, { size: "NORMAL", radars: ["WEB"] })).toHaveLength(12);
    const weak = Array.from({ length: 20 }, (_, i) => story(`w${i}`, "WEB", 0.2));
    expect(selectBrief(weak, { size: "NORMAL", radars: ["WEB"] })).toHaveLength(10);
  });

  test("tes sujets d'abord, au plus la moitié du brief", () => {
    const candidates = [
      ...Array.from({ length: 10 }, (_, i) => story(`t${i}`, "WEB", 0.1, true)),
      ...Array.from({ length: 10 }, (_, i) => story(`o${i}`, "WEB", 0.5)),
    ];
    const ids = selectBrief(candidates, { size: "SHORT", radars: ["WEB"] }).map((s) => s.id);
    expect(ids.filter((id) => id.startsWith("t"))).toHaveLength(4);
  });

  test("un radar désactivé n'apparaît pas", () => {
    const ids = selectBrief([story("a", "AI", 0.9), story("w", "WEB", 0.5)], { size: "SHORT", radars: ["WEB"] }).map((s) => s.id);
    expect(ids).toEqual(["w"]);
  });
});

describe("les paramètres de l'URL", () => {
  test("valeurs par défaut sûres", () => {
    expect(readBriefParams({})).toEqual({ period: "today", radar: null, showAll: false });
    expect(readBriefParams({ vue: "n'importe", radar: "tv" })).toEqual({ period: "today", radar: null, showAll: false });
    expect(readBriefParams({ vue: "semaine", radar: "ia", tout: "1" })).toEqual({ period: "week", radar: "AI", showAll: true });
    expect(readBriefParams({ radar: "sujets" }).radar).toBe("TOPICS");
  });

  test("briefHref fait l'aller-retour", () => {
    expect(briefHref({ period: "today" })).toBe("/");
    const href = briefHref({ period: "week", radar: "MOBILE", showAll: true });
    expect(href).toBe("/?vue=semaine&radar=mobile&tout=1");
    expect(briefHref({ period: "today", radar: "TOPICS" })).toBe("/?radar=sujets");
    expect(readBriefParams(Object.fromEntries(new URL(href, "http://x").searchParams))).toEqual({
      period: "week",
      radar: "MOBILE",
      showAll: true,
    });
  });
});

describe("toStoryView", () => {
  const item = (name: string, type: "RSS" | "HACKERNEWS" | "LOBSTERS", trust: number, points: number | null, excerpt: string | null = null) => ({
    url: `https://${name.toLowerCase().replace(/\W/g, "")}.dev/post`,
    excerpt,
    points,
    source: { name, type, trust },
  });

  test("le lien et l'extrait de la source la plus sûre, les votes de la discussion", () => {
    const view = toStoryView(
      {
        id: "s1",
        title: "Securing connections",
        radar: "MOBILE",
        type: null,
        firstSeenAt: new Date(now.getTime() - 3 * 3600 * 1000),
        items: [item("Hacker News · Android", "HACKERNEWS", 0.7, 45), item("Android Developers", "RSS", 1, null, "Le billet officiel.")],
      },
      now,
    );
    expect(view).toMatchObject({
      url: "https://androiddevelopers.dev/post",
      excerpt: "Le billet officiel.",
      age: "il y a 3 h",
      meta: "Hacker News, Android Developers · 45 points sur Hacker News",
    });
    expect(view.radar.label).toBe("Mobile");
  });

  test("une seule discussion : pas besoin de répéter la plateforme", () => {
    const view = toStoryView(
      { id: "s2", title: "x", radar: "WEB", type: "VULNERABILITY", firstSeenAt: now, items: [item("Lobsters", "LOBSTERS", 0.7, 12)] },
      now,
    );
    expect(view.meta).toBe("Lobsters · 12 points");
    expect(view.type).toEqual({ label: "Faille", warning: true });
  });

  test("tes sujets touchés, triés", () => {
    const view = toStoryView(
      {
        id: "s5",
        title: "x",
        radar: "WEB",
        type: null,
        firstSeenAt: now,
        topics: [{ topic: { name: "WordPress" } }, { topic: { name: "PHP" } }],
        items: [item("PHP", "RSS", 1, null)],
      },
      now,
    );
    expect(view.topics).toEqual(["PHP", "WordPress"]);
  });

  test("la carte de l'IA, si elle est complète", () => {
    const base = { id: "s4", title: "x", radar: "WEB" as const, type: null, firstSeenAt: now, items: [item("PHP", "RSS", 1, null, "Extrait.")] };
    expect(toStoryView({ ...base, card: { passe: "A.", pourquoi: "B.", contexte: null } }, now).card).toEqual({ passe: "A.", pourquoi: "B.", contexte: null });
    expect(toStoryView({ ...base, card: { miseDeCote: "2026-12-30" } }, now).card).toBeNull();
    expect(toStoryView(base, now).excerpt).toBe("Extrait.");
  });

  test("ni votes sous le seuil, ni extrait fait de liens", () => {
    const view = toStoryView(
      { id: "s3", title: "x", radar: "WEB", type: null, firstSeenAt: now, items: [item("Hacker News", "HACKERNEWS", 0.7, 3, "https://a.com/1 https://b.com/2")] },
      now,
    );
    expect(view.meta).toBe("Hacker News");
    expect(view.excerpt).toBeNull();
  });
});

describe("format", () => {
  test("timeAgo", () => {
    expect(timeAgo(now, now)).toBe("à l\u2019instant");
    expect(timeAgo(new Date(now.getTime() - 12 * 60 * 1000), now)).toBe("il y a 12 min");
    expect(timeAgo(new Date(now.getTime() - 50 * 3600 * 1000), now)).toBe("il y a 2 j");
    expect(timeAgo(new Date(now.getTime() + 60 * 1000), now)).toBe("à l\u2019instant");
  });

  test("nombres et pluriels", () => {
    expect(formatCount(1234)).toBe("1\u202f234");
    expect(plural(1, "source")).toBe("1 source");
    expect(plural(3, "source")).toBe("3 sources");
  });
});
