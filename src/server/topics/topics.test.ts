// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

import { PACKAGE_ECOSYSTEMS } from "@/server/ai/schemas";
import { RADAR_SOURCES } from "@/server/sources";

import { CATALOG, findInCatalog, SUGGESTED_TOPICS } from "./catalog";
import { prepareTopic, verifyPackage, verifyRepo } from "./prepare";
import { cleanTerms, planTopicSet, pruneRedundantAliases, relatesTo, sameSubject } from "./rules";
import { allSourceDefinitions, hnTerms, type TopicForSources, topicSources } from "./sources";

const asTopic = (name: string, id = name): TopicForSources => {
  const entry = findInCatalog(name);
  if (!entry) throw new Error(`${name} absent du catalogue`);
  return { id, ...entry };
};

describe("le catalogue et ses sources dédiées", () => {
  test("dépôts « owner/repo », paquets « écosystème:nom » d'un écosystème vérifiable", () => {
    for (const entry of CATALOG) {
      if (entry.repo) expect(entry.repo, entry.name).toMatch(/^[\w.-]+\/[\w.-]+$/);
      for (const pkg of entry.packages) {
        const ecosystem = pkg.slice(0, pkg.indexOf(":"));
        expect(PACKAGE_ECOSYSTEMS as readonly string[], `${entry.name} : ${pkg}`).toContain(ecosystem);
      }
      if (entry.feed) expect(entry.feed, entry.name).toMatch(/^https:\/\//);
    }
    for (const name of SUGGESTED_TOPICS) expect(findInCatalog(name), name).toBeDefined();
  });

  test("Next.js : ses versions, ses failles et une recherche HN de deux termes", () => {
    expect(topicSources(asTopic("Next.js", "t1"))).toEqual([
      { type: "GITHUB_RELEASES", identifier: "vercel/next.js", name: "Next.js", radar: "WEB", kind: "OFFICIAL", topicId: "t1" },
      { type: "OSV", identifier: "npm:next", name: "Failles · Next.js", radar: "WEB", kind: "OFFICIAL", topicId: "t1" },
      {
        type: "HACKERNEWS",
        identifier: "search:Next.js|NextJS",
        name: "Hacker News · Next.js",
        radar: "WEB",
        kind: "COMMUNITY",
        topicId: "t1",
      },
    ]);
  });

  test("PostgreSQL passe par les annonces de version de son flux ; un sujet sans rien d'officiel n'a que sa recherche HN", () => {
    expect(topicSources(asTopic("PostgreSQL")).map((s) => `${s.type} ${s.identifier}`)).toEqual([
      "RSS https://www.postgresql.org/news.rss#versions",
      "HACKERNEWS search:PostgreSQL|Postgres",
    ]);
    expect(topicSources(asTopic("Agents IA")).map((s) => s.identifier)).toEqual(["search:AI agent|AI agents"]);
  });

  test("les termes HN : sans doublon de casse ni « | », le nom en dernier recours", () => {
    expect(hnTerms({ name: "PostgreSQL", aliases: ["PostgreSQL", "postgresql", "Postgres"] })).toEqual(["PostgreSQL", "Postgres"]);
    expect(hnTerms({ name: "Hono", aliases: ["a|b"] })).toEqual(["Hono"]);
  });

  test("une source déjà dans un radar le reste ; partagée entre deux sujets, elle va au premier", () => {
    const flutter = asTopic("Flutter", "t-flutter");
    const definitions = allSourceDefinitions(RADAR_SOURCES, [flutter, { ...flutter, id: "t-bis", name: "Dart" }]);
    const flutterRepo = definitions.filter((d) => d.type === "GITHUB_RELEASES" && d.identifier === "flutter/flutter");
    expect(flutterRepo).toHaveLength(1);
    expect(flutterRepo[0].topicId).toBeUndefined();
    expect(definitions.filter((d) => d.identifier === "search:Flutter|Dart")).toHaveLength(1);
    expect(definitions.slice(0, RADAR_SOURCES.length)).toEqual(RADAR_SOURCES);
  });
});

describe("planTopicSet (le premier lancement)", () => {
  const current = [
    { id: "t-pg", name: "PostgreSQL", aliases: ["PostgreSQL", "Postgres"] },
    { id: "t-wp", name: "WordPress", aliases: ["WordPress"] },
    { id: "t-nest", name: "NestJS", aliases: ["NestJS", "Nest"] },
  ];
  const canonical = (name: string) => findInCatalog(name)?.name ?? name;

  test("garde ce qui est choisi, ajoute le reste, retire ce qui n'est plus choisi", () => {
    expect(planTopicSet(current, ["postgres", "nestjs", "Next.js", "LangChain", "next.js"], canonical)).toEqual({
      keep: ["t-pg", "t-nest"],
      add: ["Next.js", "LangChain"],
      remove: [{ id: "t-wp", name: "WordPress" }],
    });
  });

  test("rien de choisi : tout est retiré", () => {
    expect(planTopicSet(current, ["  "], canonical).remove).toHaveLength(3);
  });
});

describe("les règles des sujets", () => {
  test("cleanTerms : espaces resserrés, 2 à 40 caractères, sans « | » ni doublon, la casse gardée", () => {
    expect(cleanTerms([" Next.js ", "next.js", "Next.js", "x", "a|b", "Next   JS"], 8)).toEqual(["Next.js", "next.js", "Next JS"]);
    expect(cleanTerms(["a1", "b2", "c3"], 2)).toEqual(["a1", "b2"]);
  });

  test("sameSubject : la même chose autrement écrite, pas un autre sujet", () => {
    expect(sameSubject("LangChain", "langchain")).toBe(true);
    expect(sameSubject("Three.js", "three js")).toBe(true);
    expect(sameSubject("Hono.js", "hono")).toBe(false);
  });

  test("relatesTo : le dépôt ou le paquet porte le nom du sujet", () => {
    expect(relatesTo("honojs/hono", ["Hono"])).toBe(true);
    expect(relatesTo("vercel/next.js", ["Next.js"])).toBe(true);
    expect(relatesTo("next", ["Next.js"])).toBe(true);
    expect(relatesTo("torch", ["PyTorch"])).toBe(true);
    expect(relatesTo("@modelcontextprotocol/sdk", ["MCP", "Model Context Protocol"])).toBe(true);
    expect(relatesTo("golang/go", ["Go"])).toBe(true);
    // Un nom court doit être un mot entier : « go » n'est pas dans « google ».
    expect(relatesTo("google/zx", ["Go"])).toBe(false);
    expect(relatesTo("facebook/react", ["Preact"])).toBe(false);
    expect(relatesTo("drizzle-team/drizzle-orm", ["Drizzle"])).toBe(true);
    expect(relatesTo("three", ["Three.js"])).toBe(true);
    expect(relatesTo("Maven:org.jetbrains.kotlin:kotlin-stdlib", ["Kotlin"])).toBe(true);
    // Les deux moitiés collées contiennent « webgpu » : chaque partie compte à part.
    expect(relatesTo("gpuweb/gpuweb", ["WebGPU"])).toBe(false);
  });

  test("pruneRedundantAliases : sans les expressions qui contiennent déjà un alias", () => {
    expect(pruneRedundantAliases(["LangChain", "LangChain SDK", "LangChain.io", "langchain", "DrizzleORM", "WebGPU (API)"])).toEqual([
      "LangChain",
      "langchain",
      "DrizzleORM",
      "WebGPU (API)",
    ]);
    expect(pruneRedundantAliases(["WebGPU", "WebGPU (API)", "WebGPU API"])).toEqual(["WebGPU"]);
  });
});

const groqAnswer = (data: unknown) =>
  new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(data) } }], usage: {} }));
const options = (fetchMock: (url: string) => Promise<Response>) => ({
  apiKey: "gsk_test",
  githubToken: "github_pat_test",
  fetch: vi.fn(fetchMock) as unknown as typeof fetch,
});

describe("prepareTopic", () => {
  test("un sujet du catalogue est prêt sans appel réseau", async () => {
    const opts = options(async () => {
      throw new Error("aucun appel attendu");
    });
    const prepared = await prepareTopic("  postgres ", opts);
    expect(prepared).toMatchObject({ name: "PostgreSQL", via: "catalog", feed: "https://www.postgresql.org/news.rss" });
    expect(opts.fetch).not.toHaveBeenCalled();
  });

  test("un sujet inconnu : Groq propose, le code garde ce qui se vérifie", async () => {
    const opts = options(async (url) => {
      if (url.includes("api.groq.com")) {
        return groqAnswer({
          connu: true,
          nom: "LangChain",
          radar: "ia",
          alias: ["LangChain", "langchain", "x"],
          contexte: [],
          depot: "langchain-ai/langchain",
          paquets: [
            { ecosysteme: "PyPI", nom: "langchain" },
            { ecosysteme: "npm", nom: "langchain-imaginaire" },
            { ecosysteme: "npm", nom: "openai" },
          ],
        });
      }
      if (url === "https://api.github.com/repos/langchain-ai/langchain") {
        return new Response(JSON.stringify({ full_name: "langchain-ai/langchain", archived: false, fork: false, stargazers_count: 120000 }));
      }
      if (url === "https://api.deps.dev/v3/systems/pypi/packages/langchain") return new Response("{}");
      return new Response("package not found", { status: 404 });
    });
    const prepared = await prepareTopic("langchain", opts);
    expect(prepared).toEqual({
      name: "LangChain",
      aliases: ["LangChain", "langchain"],
      contextTerms: [],
      radar: "AI",
      repo: "langchain-ai/langchain",
      packages: ["PyPI:langchain"],
      feed: null,
      via: "groq",
      // « openai » ne porte pas le nom du sujet : écarté sans même interroger le registre.
      rejected: ["npm:langchain-imaginaire", "npm:openai"],
    });
  });

  test("Groq ne connaît pas le sujet, ou son quota est atteint : le nom seul", async () => {
    const unknown = await prepareTopic(
      "Zorblax",
      options(async () => groqAnswer({ connu: false, nom: "", radar: "web", alias: [], contexte: [], depot: null, paquets: [] })),
    );
    expect(unknown).toMatchObject({ name: "Zorblax", aliases: ["Zorblax"], repo: null, packages: [], via: "name", reason: "unknown" });
    const quota = await prepareTopic("Zorblax", options(async () => new Response("trop", { status: 429, headers: { "retry-after": "60" } })));
    expect(quota).toMatchObject({ via: "name", reason: "quota" });
  });

  test("Groq demande d'attendre une seconde : on attend, puis on redemande", async () => {
    let calls = 0;
    const prepared = await prepareTopic(
      "Zorblax",
      options(async () =>
        ++calls === 1
          ? new Response("trop", { status: 429, headers: { "retry-after": "1" } })
          : groqAnswer({ connu: true, nom: "Zorblax", radar: "web", alias: ["Zorblax"], contexte: [], depot: null, paquets: [] }),
      ),
    );
    expect(calls).toBe(2);
    expect(prepared).toMatchObject({ via: "groq", name: "Zorblax" });
  });

  test("Groq ne peut pas changer de sujet : son nom n'est gardé que s'il s'écrit pareil", async () => {
    const answer = (alias: string[]) =>
      options(async (url) =>
        url.includes("api.groq.com")
          ? groqAnswer({ connu: true, nom: "Drizzle ORM", radar: "web", alias, contexte: [], depot: null, paquets: [] })
          : new Response("", { status: 404 }),
      );
    // « Drizzle ORM » n'est pas « drizzle » écrit autrement ; « Drizzle », oui.
    expect(await prepareTopic("drizzle", answer(["Drizzle ORM"]))).toMatchObject({ name: "drizzle", aliases: ["drizzle", "Drizzle ORM"] });
    expect(await prepareTopic("drizzle", answer(["Drizzle", "Drizzle ORM", "drizzle-orm"]))).toMatchObject({
      name: "Drizzle",
      aliases: ["Drizzle", "drizzle-orm"],
    });
  });

  test("un dépôt archivé, trop petit ou sans le nom du sujet est écarté", async () => {
    const repo = (data: Record<string, unknown>) =>
      verifyRepo("owner/hono", ["Hono"], options(async () => new Response(JSON.stringify({ full_name: "owner/hono", stargazers_count: 500, ...data }))));
    expect(await repo({})).toBe("owner/hono");
    expect(await repo({ archived: true })).toBeNull();
    expect(await repo({ stargazers_count: 12 })).toBeNull();
    expect(await repo({ full_name: "owner/other" })).toBeNull();
    expect(await verifyRepo("pas un dépôt", ["Hono"], options(async () => new Response("{}")))).toBeNull();
  });

  test("un paquet Packagist ou Pub se vérifie dans son propre registre", async () => {
    const seen: string[] = [];
    const opts = options(async (url) => {
      seen.push(url);
      return new Response("{}");
    });
    expect(await verifyPackage("Packagist", "laravel/framework", ["Laravel"], opts)).toBe(true);
    expect(await verifyPackage("Pub", "riverpod", ["Riverpod"], opts)).toBe(true);
    expect(seen).toEqual(["https://repo.packagist.org/p2/laravel/framework.json", "https://pub.dev/api/packages/riverpod"]);
  });
});
