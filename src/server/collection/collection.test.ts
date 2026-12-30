// @vitest-environment node
import { describe, expect, test } from "vitest";

import type { RawItem, SourceDefinition } from "@/server/sources";

import { keepRecent, MAX_AGE_DAYS } from "./store";
import { planSourceSync } from "./sync";

const def = (identifier: string, extra: Partial<SourceDefinition> = {}): SourceDefinition => ({
  type: "RSS",
  identifier,
  name: identifier,
  radar: "WEB",
  kind: "OFFICIAL",
  ...extra,
});

const row = (identifier: string, extra: Record<string, unknown> = {}) => ({
  id: "s1",
  type: "RSS" as const,
  identifier,
  name: identifier,
  radar: "WEB" as const,
  kind: "OFFICIAL" as const,
  topicId: null,
  ...extra,
});

describe("planSourceSync", () => {
  test("crée les sources nouvelles, ne touche pas celles qui n'ont pas changé", () => {
    const existing = [row("a")];
    const plan = planSourceSync(existing, [def("a"), def("b")]);
    expect(plan.create.map((d) => d.identifier)).toEqual(["b"]);
    expect(plan.update).toEqual([]);
  });

  test("met à jour le nom, le radar ou le genre, jamais la confiance", () => {
    const existing = [row("a", { name: "Ancien", kind: "BLOG" })];
    const plan = planSourceSync(existing, [def("a", { name: "Nouveau", radar: "AI", kind: "OFFICIAL" })]);
    expect(plan.update).toEqual([{ id: "s1", data: { name: "Nouveau", radar: "AI", kind: "OFFICIAL", topicId: null } }]);
    expect(plan.update[0].data).not.toHaveProperty("trust");
  });

  test("le même identifiant avec un autre type est une autre source", () => {
    expect(planSourceSync([row("x")], [def("x", { type: "GITHUB_RELEASES" })]).create).toHaveLength(1);
  });

  test("relie une source à son sujet, puis la rattache au nouveau si tu l'ajoutes à nouveau", () => {
    // Un sujet retiré laisse sa source sans sujet (onDelete: SetNull) ; rajouté, il a un autre id.
    const plan = planSourceSync([row("npm:next", { type: "OSV" })], [def("npm:next", { type: "OSV", topicId: "t2" })]);
    expect(plan.update).toEqual([{ id: "s1", data: { name: "npm:next", radar: "WEB", kind: "OFFICIAL", topicId: "t2" } }]);
    expect(planSourceSync([row("a", { topicId: "t1" })], [def("a", { topicId: "t1" })]).update).toEqual([]);
  });
});

describe("keepRecent", () => {
  const now = new Date("2026-12-25T12:00:00Z");
  const item = (daysAgo: number): RawItem => ({
    url: `https://x.dev/${daysAgo}`,
    title: "t",
    excerpt: null,
    publishedAt: new Date(now.getTime() - daysAgo * 86_400_000),
    points: null,
  });

  test(`garde les ${MAX_AGE_DAYS} derniers jours`, () => {
    expect(keepRecent([item(1), item(6.9), item(7.1), item(30)], now).map((i) => i.url)).toEqual([
      "https://x.dev/1",
      "https://x.dev/6.9",
    ]);
  });

  test("ramène une date future à maintenant", () => {
    expect(keepRecent([item(-2)], now)[0].publishedAt).toEqual(now);
  });
});
