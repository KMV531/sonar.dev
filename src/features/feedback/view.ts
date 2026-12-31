import type { DismissReason, UserStoryStatus } from "@/generated/prisma/enums";

// Les mots de « Garder » et « Pas pour moi », comme la maquette (Main, Lecteur) : ce que
// chaque raison change, dit tout de suite.

export type FeedbackState = { kept: boolean; dismissed: boolean; reason: DismissReason | null };

export const NO_FEEDBACK: FeedbackState = { kept: false, dismissed: false, reason: null };

export const REASONS: { id: DismissReason; label: string; effect: string }[] = [
  { id: "ALREADY_KNEW", label: "Je le savais déjà", effect: "Noté : tu le savais déjà. sonar te montrera moins de redites sur ce sujet." },
  { id: "NOT_INTERESTING", label: "Pas intéressant", effect: "Noté : pas intéressant. sonar en tiendra compte pour les sujets proches." },
  {
    id: "TOO_TECHNICAL",
    label: "Trop technique pour moi",
    effect: "Noté : trop technique. Les prochains résumés sur ce genre de sujet seront plus simples.",
  },
  { id: "MARKETING", label: "Pub ou marketing", effect: "Noté : pub ou marketing. La source sera moins mise en avant." },
];

export const DISMISSED_MESSAGE = "Masquée. sonar t\u2019en montrera moins de ce genre.";

/** Ce que dit sonar après « Pas pour moi », avec ou sans raison. */
export function dismissedMessage(reason: DismissReason | null): string {
  return REASONS.find((choice) => choice.id === reason)?.effect ?? DISMISSED_MESSAGE;
}

/** « Gardée dans ton carnet, rubrique décembre 2026. » Le mois de ton appareil. */
export function keptMessage(now: Date, timeZone?: string): string {
  const month = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone }).format(now);
  return `Gardée dans ton carnet, rubrique ${month}.`;
}

export function feedbackStateOf(row: { status: UserStoryStatus; reason: DismissReason | null } | undefined): FeedbackState {
  if (!row) return NO_FEEDBACK;
  return { kept: row.status === "KEPT", dismissed: row.status === "DISMISSED", reason: row.reason };
}
