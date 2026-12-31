// @vitest-environment node
import { describe, expect, test } from "vitest";

import { cardsPrompt } from "@/server/ai/prompts/card";
import { detailsPrompt } from "@/server/ai/prompts/details";
import { notesPrompt } from "@/server/ai/prompts/score";
import { TRUST_BY_KIND } from "@/server/sources";

import { adjustsTrust, TRUST, trustOf, verdictOf } from "./rules";

describe("la confiance d'une source (diagramme 2)", () => {
  test("+0,05 par histoire gardée, −0,1 par « pub », depuis sa valeur de départ", () => {
    expect(trustOf(TRUST_BY_KIND.BLOG, { kept: 0, marketing: 0 })).toBe(0.5);
    expect(trustOf(TRUST_BY_KIND.BLOG, { kept: 3, marketing: 0 })).toBe(0.65);
    expect(trustOf(TRUST_BY_KIND.BLOG, { kept: 1, marketing: 1 })).toBe(0.45);
  });

  test("reste entre 0,3 et 1, sans dériver", () => {
    expect(trustOf(TRUST_BY_KIND.OFFICIAL, { kept: 4, marketing: 0 })).toBe(TRUST.max);
    expect(trustOf(TRUST_BY_KIND.BLOG, { kept: 0, marketing: 5 })).toBe(TRUST.min);
    // Recalculée depuis le départ : annuler un retour la remet comme avant, même au plafond.
    expect(trustOf(TRUST_BY_KIND.OFFICIAL, { kept: 0, marketing: 0 })).toBe(1);
    expect(trustOf(TRUST_BY_KIND.COMMUNITY, { kept: 7, marketing: 0 })).toBe(1);
    expect(trustOf(0.5, { kept: 1, marketing: 0 })).toBe(0.55);
  });

  test("seules les sources qui écrivent l'article bougent, pas celles qui relaient (HN, Lobsters, dev.to)", () => {
    expect(adjustsTrust("BLOG")).toBe(true);
    expect(adjustsTrust("OFFICIAL")).toBe(true);
    expect(adjustsTrust("COMMUNITY")).toBe(false);
  });
});

describe("ce que l'IA lit de tes retours", () => {
  test("le verdict de chaque retour ; une histoire seulement vue n'en est pas un", () => {
    expect(verdictOf("KEPT", null)).toBe("gardé");
    expect(verdictOf("DISMISSED", null)).toBe("pas pour moi");
    expect(verdictOf("DISMISSED", "ALREADY_KNEW")).toBe("déjà su");
    expect(verdictOf("DISMISSED", "MARKETING")).toBe("marketing");
    expect(verdictOf("SEEN", null)).toBeNull();
  });

  test("la note : tes derniers retours en exemples, seulement s'il y en a", () => {
    const story = { key: "h1", title: "Next.js 17", excerpt: null, source: "Next.js" };
    const without = notesPrompt([story], ["Next.js"]);
    expect(without.user).not.toContain("retours");
    const withExamples = notesPrompt([story], ["Next.js"], [
      { title: "Vercel lance un nouveau plan", verdict: "marketing" },
      { title: "React 20 RC", verdict: "gardé" },
    ]);
    expect(withExamples.user).toMatch(/^Ses derniers retours :\n\[\{"titre":"Vercel lance un nouveau plan","retour":"marketing"\}/);
    expect(withExamples.user).toContain("Histoires (lot de 1)");
    // La règle est dans le système, la même à chaque appel.
    expect(withExamples.system).toBe(without.system);
    expect(without.system).toContain("« déjà su »");
  });

  test("les cartes et le détail : les histoires trop techniques, pour écrire plus simplement les proches", () => {
    const story = { key: "h1", title: "WebGPU compute shaders", type: null, technos: ["WebGPU"], sources: [] };
    expect(cardsPrompt([story]).user).not.toContain("trop techniques");
    expect(cardsPrompt([story], ["Les shaders WGSL en détail"]).user).toMatch(/^Il a trouvé trop techniques : \["Les shaders WGSL en détail"\]/);
    expect(cardsPrompt([story]).system).toContain("écris plus simplement");
    expect(detailsPrompt("WebGPU", [], ["Les shaders WGSL en détail"]).user).toContain("Il a trouvé trop techniques");
    expect(detailsPrompt("WebGPU", []).user).not.toContain("trop techniques");
  });
});
