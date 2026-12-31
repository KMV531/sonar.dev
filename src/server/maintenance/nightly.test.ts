// @vitest-environment node
import { describe, expect, test } from "vitest";

import { addDays, daysToCount, purgeCutoffs, RETENTION, utcDay } from "./rules";

const at = (iso: string) => new Date(iso);
const iso = (days: Date[]) => days.map((day) => day.toISOString().slice(0, 10));

describe("les jours à compter (étape 5.4)", () => {
  // La tâche passe à 3 h 15 UTC le 1er janvier : hier, c'est le 31 décembre.
  const now = at("2027-01-01T03:15:00Z");

  test("le premier passage rattrape depuis le premier article, jusqu'à hier", () => {
    expect(iso(daysToCount({ now, firstData: at("2026-12-28T10:00:00Z"), lastCounted: null }))).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
    ]);
  });

  test("ensuite, seulement hier ; et hier encore si la tâche est relancée", () => {
    expect(iso(daysToCount({ now, firstData: at("2026-12-18T00:00:00Z"), lastCounted: at("2026-12-30T00:00:00Z") }))).toEqual(["2026-12-31"]);
    expect(iso(daysToCount({ now, firstData: at("2026-12-18T00:00:00Z"), lastCounted: at("2026-12-31T00:00:00Z") }))).toEqual(["2026-12-31"]);
  });

  test("une panne de quelques jours est rattrapée", () => {
    expect(iso(daysToCount({ now, firstData: at("2026-11-01T00:00:00Z"), lastCounted: at("2026-12-27T00:00:00Z") }))).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
    ]);
  });

  test(`jamais plus loin que ${RETENTION.itemDays} jours : un jour déjà purgé compterait faux`, () => {
    const days = daysToCount({ now, firstData: at("2026-06-01T00:00:00Z"), lastCounted: null });
    expect(days).toHaveLength(RETENTION.itemDays);
    expect(iso(days)[0]).toBe("2026-12-02");
    expect(iso(days).at(-1)).toBe("2026-12-31");
  });

  test("sans article, rien à compter ; un article d'aujourd'hui n'est pas encore un jour fini", () => {
    expect(daysToCount({ now, firstData: null, lastCounted: null })).toEqual([]);
    expect(iso(daysToCount({ now, firstData: at("2027-01-01T01:00:00Z"), lastCounted: null }))).toEqual(["2026-12-31"]);
  });
});

describe("les dates de purge (diagramme 4)", () => {
  test("articles après 30 jours ; histoires, retours et alertes après 90", () => {
    const now = at("2027-03-31T03:15:00Z");
    const cutoff = purgeCutoffs(now);
    expect(cutoff.items.toISOString()).toBe("2027-03-01T03:15:00.000Z");
    expect(cutoff.stories.toISOString()).toBe("2026-12-31T03:15:00.000Z");
    expect(cutoff.feedback).toEqual(cutoff.stories);
    expect(cutoff.alerts).toEqual(cutoff.stories);
  });

  test("le jour UTC", () => {
    expect(utcDay(at("2026-12-31T23:59:59Z")).toISOString()).toBe("2026-12-31T00:00:00.000Z");
    expect(addDays(utcDay(at("2026-12-31T23:59:59Z")), 1).toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });
});
