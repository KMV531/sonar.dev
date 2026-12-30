// @vitest-environment node
import { describe, expect, test } from "vitest";

import { CATALOG, DEFAULT_TOPICS, findInCatalog } from "@/server/topics/catalog";

import { compileTopic, type CompiledTopic, matchTopics } from "./topics";

const compiled = (name: string): CompiledTopic => {
  const entry = findInCatalog(name);
  if (!entry) throw new Error(`${name} absent du catalogue`);
  const topic = compileTopic({ id: entry.name, ...entry });
  if (!topic) throw new Error(`${name} ne se compile pas`);
  return topic;
};
const touches = (name: string, title: string, technos: string[] = []) =>
  matchTopics({ texts: [title], technos }, [compiled(name)]).map((match) => match.matchedBy)[0] ?? null;

describe("le catalogue", () => {
  test("tes sujets de départ y sont tous, et chaque sujet se compile", () => {
    for (const name of DEFAULT_TOPICS) expect(findInCatalog(name), name).toBeDefined();
    for (const entry of CATALOG) expect(compileTopic({ id: entry.name, ...entry }), entry.name).not.toBeNull();
    expect(new Set(CATALOG.map((entry) => entry.name)).size).toBe(CATALOG.length);
  });

  test("on retrouve un sujet par un alias, sans tenir compte de la casse", () => {
    expect(findInCatalog("postgres")?.name).toBe("PostgreSQL");
    expect(findInCatalog("model context protocol")?.name).toBe("MCP");
    expect(findInCatalog("Hono")?.name).toBe("Hono");
    expect(findInCatalog("Elixir")).toBeUndefined();
  });
});

describe("matchTopics", () => {
  test("un alias écrit tel quel, en mot entier", () => {
    expect(touches("Next.js", "What's new in Next.js 17.")).toBe("RULES");
    expect(touches("PostgreSQL", "Postgres 18 is out")).toBe("RULES");
    expect(touches("PHP", "PHPUnit 12 released")).toBeNull();
  });

  test("les majuscules comptent : React n'est pas le verbe react, Rust n'est pas la rouille", () => {
    expect(touches("React", "React 20 drops class components")).toBe("RULES");
    expect(touches("React", "How markets react to rate cuts")).toBeNull();
    expect(touches("Rust", "Rust 1.101 is out")).toBe("RULES");
  });

  test("un alias ambigu demande un mot de contexte", () => {
    expect(touches("MCP", "Building MCP servers in TypeScript")).toBe("RULES");
    expect(touches("MCP", "How I passed my Microsoft MCP exam")).toBeNull();
    expect(touches("Go", "Go 1.24 brings generic type aliases")).toBe("RULES");
    expect(touches("Go", "Go ahead and delete your tests")).toBeNull();
    expect(touches("Swift", "Swift 6.2 makes concurrency easier")).toBe("RULES");
    expect(touches("Swift", "Taylor Swift breaks streaming records")).toBeNull();
  });

  test("un mot de contexte est un mot entier : « AI » n'est pas dans « said »", () => {
    expect(touches("Gemini", "Gemini, the rocket program, he said")).toBeNull();
    expect(touches("Gemini", "Gemini 3 is Google's new AI model")).toBe("RULES");
  });

  test("une techno citée par l'IA suffit, sans contexte", () => {
    expect(touches("MCP", "A new way to plug tools into assistants", ["MCP"])).toBe("AI");
    expect(touches("Claude", "Sabotage report", ["Claude Opus"])).toBe("AI");
    expect(touches("PHP", "Unrelated", ["Python"])).toBeNull();
  });

  test("un article d'une source officielle du sujet le touche, même sans son nom", () => {
    const vue = compiled("Vue.js");
    expect(matchTopics({ texts: ["core v3.5.48"], technos: [], sourceTopicIds: ["Vue.js"] }, [vue])).toEqual([
      { topicId: "Vue.js", matchedBy: "SOURCE" },
    ]);
    expect(matchTopics({ texts: ["core v3.5.48"], technos: [], sourceTopicIds: ["React"] }, [vue])).toEqual([]);
  });
});
