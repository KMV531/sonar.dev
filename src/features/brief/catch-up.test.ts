// @vitest-environment node
import { describe, expect, test } from "vitest";

import { ONBOARDING_GROUPS } from "@/features/onboarding/view";
import { cleanRadars, SIZE_CHOICES } from "@/features/settings/view";
import { CATCH_UP_SIZE, selectBrief } from "@/server/ranking/brief";
import { planTopicLinks } from "@/server/stories/rank";
import { findInCatalog } from "@/server/topics/catalog";

import { briefHref, catchUpLabels, readBriefParams } from "./view";
import { catchUpStart, catchUpTab, nextVisit } from "./visit";

const now = new Date("2026-12-31T12:00:00Z");
const ago = (hours: number) => new Date(now.getTime() - hours * 3_600_000);

describe("tes visites", () => {
  test("le premier passage, une visite qui continue, puis une pause de plus de 2 h", () => {
    expect(nextVisit({ lastSeenAt: null, previousVisitAt: null }, now)).toEqual({ lastSeenAt: now });
    // Moins de 5 minutes après : rien à écrire.
    expect(nextVisit({ lastSeenAt: ago(0.05), previousVisitAt: null }, now)).toBeNull();
    expect(nextVisit({ lastSeenAt: ago(1), previousVisitAt: ago(30) }, now)).toEqual({ lastSeenAt: now });
    expect(nextVisit({ lastSeenAt: ago(3), previousVisitAt: ago(30) }, now)).toEqual({ lastSeenAt: now, previousVisitAt: ago(3) });
  });

  test("la vue « Depuis » part du dernier passage quand une visite commence, sinon de la précédente", () => {
    // De retour après 19 jours : la page s'affiche avant que le passage soit noté.
    expect(catchUpStart({ lastSeenAt: ago(19 * 24), previousVisitAt: ago(25 * 24) }, now)).toEqual(ago(19 * 24));
    // Même visite, dix minutes plus tard : le passage a été noté, la fin de la visite d'avant reste.
    expect(catchUpStart({ lastSeenAt: ago(0.2), previousVisitAt: ago(19 * 24) }, now)).toEqual(ago(19 * 24));
    expect(catchUpStart({ lastSeenAt: null, previousVisitAt: null }, now)).toBeNull();
  });

  test("l'onglet apparaît après plus d'un jour, et s'ouvre de lui-même après 3", () => {
    expect(catchUpTab(null, now)).toEqual({ visible: false, isDefault: false, days: 0 });
    expect(catchUpTab(ago(20), now).visible).toBe(false);
    expect(catchUpTab(ago(30), now)).toEqual({ visible: true, isDefault: false, days: 1 });
    expect(catchUpTab(ago(19 * 24 + 5), now)).toEqual({ visible: true, isDefault: true, days: 19 });
    expect(catchUpLabels(19)).toEqual({ tab: "Depuis ta visite, 19\u00a0j", title: "Depuis ta dernière visite, il y a 19 jours" });
    expect(catchUpLabels(1).title).toBe("Depuis ta dernière visite, il y a 1 jour");
  });
});

describe("les adresses avec une vue par défaut", () => {
  test("« depuis » seulement si l'onglet existe ; sans vue, celle par défaut", () => {
    expect(readBriefParams({ vue: "depuis" }).period).toBe("today");
    expect(readBriefParams({ vue: "depuis" }, { canCatchUp: true }).period).toBe("since");
    expect(readBriefParams({}, { defaultPeriod: "since", canCatchUp: true }).period).toBe("since");
    expect(readBriefParams({ vue: "jour" }, { defaultPeriod: "since", canCatchUp: true }).period).toBe("today");
  });

  test("la vue par défaut n'a pas de paramètre, les autres oui", () => {
    expect(briefHref({ period: "since", defaultPeriod: "since" })).toBe("/");
    expect(briefHref({ period: "today", defaultPeriod: "since" })).toBe("/?vue=jour");
    expect(briefHref({ period: "since" })).toBe("/?vue=depuis");
    expect(briefHref({ period: "today" })).toBe("/");
  });
});

describe("le brief avec tes radars", () => {
  const story = (id: string, radar: "WEB" | "MOBILE" | "AI", score: number, touchesTopic = false) => ({ id, radar, score, touchesTopic });

  test("un radar coupé retire sa culture générale, pas ce qui touche tes sujets", () => {
    const ids = selectBrief([story("m-sujet", "MOBILE", 0.3, true), story("m", "MOBILE", 0.9), story("w", "WEB", 0.5)], {
      size: "SHORT",
      radars: ["WEB", "AI"],
    }).map((s) => s.id);
    expect(ids).toEqual(["w", "m-sujet"]);
  });

  test("« Depuis ta dernière visite » garde 15 histoires, quelle que soit la taille du brief", () => {
    const many = Array.from({ length: 30 }, (_, i) => story(`s${i}`, "WEB", 0.1 + i / 100));
    expect(selectBrief(many, { size: "SHORT", radars: ["WEB"], limits: { min: CATCH_UP_SIZE, max: CATCH_UP_SIZE } })).toHaveLength(15);
  });
});

describe("les réglages et le premier lancement", () => {
  test("les radars gardés, dans l'ordre et sans inconnu ; les tailles et leurs fourchettes", () => {
    expect(cleanRadars(["AI", "TV", "WEB", "AI"])).toEqual(["WEB", "AI"]);
    expect(cleanRadars([])).toEqual([]);
    expect(SIZE_CHOICES.map((choice) => choice.hint)).toEqual(["5 à 8 par jour", "10 à 15 par jour", "20 à 25 par jour"]);
  });

  test("les sujets proposés au premier lancement sont tous dans le catalogue", () => {
    for (const name of ONBOARDING_GROUPS.flatMap((group) => group.names)) expect(findInCatalog(name)?.name, name).toBe(name);
  });
});

describe("planTopicLinks", () => {
  test("ajoute, retire, et corrige la raison d'un lien au lieu de le recréer", () => {
    const plan = planTopicLinks([
      {
        before: {
          id: "s1",
          topics: [
            { topicId: "pg", matchedBy: "SOURCE" },
            { topicId: "php", matchedBy: "RULES" },
          ],
        },
        matches: [
          { topicId: "pg", matchedBy: "RULES" },
          { topicId: "mcp", matchedBy: "AI" },
        ],
      },
    ]);
    expect(plan).toEqual({
      add: [{ storyId: "s1", topicId: "mcp", matchedBy: "AI" }],
      remove: [{ storyId: "s1", topicId: "php" }],
      update: [{ storyId: "s1", topicId: "pg", matchedBy: "RULES" }],
    });
  });
});
