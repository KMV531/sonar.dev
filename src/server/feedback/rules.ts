import type { DismissReason, SourceKind, UserStoryStatus } from "@/generated/prisma/enums";

// Tes retours (diagramme 2, étape 5.1) : « Garder », et « Pas pour moi » avec ou sans
// raison. Pas de modèle à entraîner : des chiffres en base et quelques exemples dans les
// demandes à Groq. Fonctions pures, testées ; feedback.ts lit et écrit la base.

/** La confiance d'une source : sa valeur de départ, +0,05 par histoire gardée, −0,1 par « pub ». */
export const TRUST = { min: 0.3, max: 1, kept: 0.05, marketing: -0.1 } as const;
/** Les derniers retours donnés en exemple à l'IA qui note les histoires. */
export const NOTE_EXAMPLES = 8;
/** Les dernières histoires « trop techniques », données à l'IA qui écrit cartes et détails. */
export const SIMPLER_EXAMPLES = 5;

/**
 * Seules les sources qui écrivent l'article bougent : un blog, un dépôt, un flux officiel.
 * Hacker News, Lobsters ou dev.to ne font que relayer : une pub qu'ils relaient n'est pas
 * la leur.
 */
export function adjustsTrust(kind: SourceKind): boolean {
  return kind !== "COMMUNITY";
}

export function trustOf(base: number, counts: { kept: number; marketing: number }): number {
  const value = base + TRUST.kept * counts.kept + TRUST.marketing * counts.marketing;
  // Arrondi au centième : des additions de 0,05 ne doivent pas dériver (0,7500000001).
  return Math.round(Math.min(TRUST.max, Math.max(TRUST.min, value)) * 100) / 100;
}

export type Verdict = "gardé" | "déjà su" | "pas intéressant" | "trop technique" | "marketing" | "pas pour moi";

const VERDICTS: Record<DismissReason, Verdict> = {
  ALREADY_KNEW: "déjà su",
  NOT_INTERESTING: "pas intéressant",
  TOO_TECHNICAL: "trop technique",
  MARKETING: "marketing",
};

/** Le retour tel que l'IA le lit. Une histoire seulement vue n'en est pas un. */
export function verdictOf(status: UserStoryStatus, reason: DismissReason | null): Verdict | null {
  if (status === "KEPT") return "gardé";
  if (status === "DISMISSED") return reason ? VERDICTS[reason] : "pas pour moi";
  return null;
}
