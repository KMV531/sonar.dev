// @vitest-environment node
import { describe, expect, test } from "vitest";

import type { PreparedTopic } from "@/server/topics/prepare";

import { addedMessage, splitTerms, watchLabels } from "./view";

const prepared = (extra: Partial<PreparedTopic>): PreparedTopic => ({
  name: "Hono",
  aliases: ["Hono"],
  contextTerms: [],
  radar: "WEB",
  repo: null,
  packages: [],
  feed: null,
  via: "groq",
  rejected: [],
  ...extra,
});

describe("la section « Tes sujets »", () => {
  test("ce que sonar suit pour un sujet, en clair", () => {
    expect(
      watchLabels({
        repo: "vercel/next.js",
        packages: ["npm:next", "Maven:org.jetbrains.kotlin:kotlin-stdlib"],
        feed: "https://www.postgresql.org/news.rss",
        hnTerms: ["Next.js", "NextJS"],
      }),
    ).toEqual([
      "Versions de vercel/next.js",
      "Failles de next (npm), org.jetbrains.kotlin:kotlin-stdlib (Maven)",
      "Versions annoncées sur postgresql.org",
      "Hacker News : «\u00a0Next.js\u00a0», «\u00a0NextJS\u00a0»",
    ]);
  });

  test("le message après un ajout dit ce qui est suivi, et ce qui a été écarté", () => {
    expect(addedMessage(prepared({ repo: "honojs/hono", packages: ["npm:hono"], rejected: ["npm:hono-x"] }))).toBe(
      "«\u00a0Hono\u00a0» ajouté. Suivi en plus des actus : versions de honojs/hono, failles de hono. " +
        "Écarté à la vérification : npm:hono-x. Ses 7 derniers jours arrivent au prochain passage de la collecte.",
    );
    expect(addedMessage(prepared({ via: "catalog" }))).toContain("Pas de dépôt officiel : sonar suivra les actus.");
    expect(addedMessage(prepared({ via: "name", reason: "quota" }))).toBe(
      "«\u00a0Hono\u00a0» ajouté avec son seul nom (le quota de Groq est atteint) : sonar suivra les actus. Tu peux compléter ses alias.",
    );
  });

  test("une liste tapée à la main, séparée par des virgules", () => {
    expect(splitTerms(" Next.js, NextJS ,, next.js ")).toEqual(["Next.js", "NextJS", "next.js"]);
  });
});
