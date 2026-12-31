import type { Radar } from "@/generated/prisma/enums";

// La palette ⌘K (étape 5.3), comme l'écran « Recherche » de la maquette : retrouver une
// histoire ou une note du carnet, suivre un sujet. La recherche se fait dans Postgres, sans
// IA : chaque mot tapé doit commencer un mot du texte (« rus » trouve Rust, pas « trust »),
// accents et majuscules ignorés. Fonctions pures, partagées par la route /api/search et le
// navigateur.

export type SearchFollow = { kind: "new" | "followed"; name: string };

export type SearchResponse = {
  query: string;
  /** « Suivre « Rust » », ou « Rust est déjà dans tes sujets ». */
  follow: SearchFollow | null;
  stories: { id: string; title: string; radar: Radar; meta: string }[];
  notes: { id: string; title: string; text: string; date: string }[];
  /** Pour « Essaie : », quand rien n'est tapé : tes sujets. */
  examples: string[];
};

export const EMPTY_SEARCH: SearchResponse = { query: "", follow: null, stories: [], notes: [], examples: [] };

/** Au plus 5 mots de 2 lettres ou plus : de quoi chercher, pas de quoi charger la base. */
const MAX_WORDS = 5;
export const MAX_QUERY = 80;

/** Une lettre sans accent, en minuscule : « É » devient « e ». */
const foldChar = (char: string) => char.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function fold(text: string): string {
  return [...text].map(foldChar).join("");
}

/**
 * Les mots de la recherche, sans accents ni majuscules. La même chose côté Postgres :
 * translate(lower(…)) dans queries.ts, avec les lettres accentuées du français.
 */
export function searchWords(query: string): string[] {
  const words = fold(query.slice(0, MAX_QUERY))
    // « next.js », « c++ » et « c# » restent entiers ; « react-native » donne deux mots.
    .split(/[^\p{L}\p{N}.+#]+/u)
    .map((word) => word.replace(/^\.+|\.+$/g, ""))
    .filter((word) => word.length >= 2);
  return [...new Set(words)].slice(0, MAX_WORDS);
}

/**
 * L'expression Postgres d'un mot cherché en début de mot : « \mnext\.js ». \m marque le
 * début d'un mot ; les caractères spéciaux sont échappés, « . » ou « + » restent eux-mêmes.
 */
export function wordPattern(word: string): string {
  return `\\m${word.replace(/[.^$*+?()[\]{}|\\]/g, (char) => `\\${char}`)}`;
}

const isWordChar = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}_]/u.test(char);

export type HighlightPart = { text: string; hit: boolean };

/** Le texte découpé autour des mots trouvés, pour les surligner comme la maquette. */
export function highlight(text: string, words: string[]): HighlightPart[] {
  if (words.length === 0) return [{ text, hit: false }];
  // Le texte replié lettre par lettre, et pour chaque lettre repliée sa position d'origine.
  const chars = [...text];
  let folded = "";
  const origin: number[] = [];
  chars.forEach((char, index) => {
    const piece = foldChar(char);
    folded += piece;
    for (let i = 0; i < piece.length; i += 1) origin.push(index);
  });
  const marked = new Array<boolean>(chars.length).fill(false);
  for (const word of words) {
    for (let at = folded.indexOf(word); at !== -1; at = folded.indexOf(word, at + 1)) {
      // Comme \m dans Postgres : seulement au début d'un mot.
      if (isWordChar(folded[at - 1])) continue;
      for (let i = at; i < at + word.length; i += 1) marked[origin[i]] = true;
    }
  }
  const parts: HighlightPart[] = [];
  chars.forEach((char, index) => {
    const last = parts.at(-1);
    if (last && last.hit === marked[index]) last.text += char;
    else parts.push({ text: char, hit: marked[index] });
  });
  return parts;
}

/** « Aller à », quand rien n'est tapé. */
export const NAVIGATION = [
  { label: "Le brief", href: "/" },
  { label: "Ton carnet", href: "/carnet" },
  { label: "Réglages et sujets", href: "/reglages" },
] as const;
