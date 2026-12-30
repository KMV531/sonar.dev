import type { SourceKind } from "@/generated/prisma/enums";

// Le filtre de base (diagramme 2) : ce qui n'est pas de l'actualité, écarté avant tout le
// reste. Les sources officielles n'y passent pas : une version, une faille ou un billet
// officiel n'est jamais du bruit, même avec un titre de deux mots (« Bun 1.5 »).

export type NoiseReason = "language" | "job" | "help" | "too-short";

/** Offres d'emploi et fils d'embauche (« Ask HN: Who is hiring? »). */
const JOB =
  /\[hiring\]|\b(who'?s hiring|who is hiring|is hiring|we'?re hiring|job (offers?|openings?|board)|remote jobs?|seeking (work|freelancers?)|freelancer\?|offres? d'emploi|on recrute)\b/i;

/** Demandes d'aide personnelles : utiles à qui les pose, pas à ta veille. */
const HELP_START =
  /^(ask hn:\s*)?(how (do|can|should) i\b|help\b|need help\b|i need (help|advice)\b|is there a way\b|comment (faire|puis-je)\b|besoin d'aide\b)/i;
const HELP_ANYWHERE = /\b(help me|need help|any advice)\b/i;

/** Au moins la moitié des lettres en alphabet latin : anglais, français et voisins. */
const MIN_LATIN_SHARE = 0.5;

function latinShare(text: string): number {
  const letters = [...text].filter((char) => /\p{L}/u.test(char));
  if (letters.length === 0) return 1;
  return letters.filter((char) => /\p{Script=Latin}/u.test(char)).length / letters.length;
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

/** Pourquoi un article est du bruit, ou null s'il passe. */
export function noiseReason(item: { title: string; excerpt: string | null }, kind: SourceKind): NoiseReason | null {
  if (kind === "OFFICIAL") return null;
  const title = item.title.trim();
  // L'alphabet d'abord : le japonais ou le chinois s'écrivent sans espaces.
  if (latinShare(`${title} ${item.excerpt ?? ""}`) < MIN_LATIN_SHARE) return "language";
  if (wordCount(title) < 2) return "too-short";
  if (JOB.test(title)) return "job";
  if (HELP_START.test(title) || HELP_ANYWHERE.test(title)) return "help";
  return null;
}
