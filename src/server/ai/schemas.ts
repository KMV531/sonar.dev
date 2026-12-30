import { z } from "zod";

import type { Depth, Novelty, Radar, StoryType } from "@/generated/prisma/enums";

// Les réponses JSON attendues de Groq. Les clés sont en français, comme dans le prompt du
// diagramme 2 ; la traduction vers les valeurs de la base est ici aussi.

const TYPES = {
  faille: "VULNERABILITY",
  version_majeure: "MAJOR_RELEASE",
  version: "RELEASE",
  annonce: "ANNOUNCEMENT",
  nouveau_modele: "NEW_MODEL",
  reecriture: "REWRITE",
  regle: "POLICY",
  outil: "TOOL",
  analyse: "ANALYSIS",
  tuto: "TUTORIAL",
  discussion: "DISCUSSION",
} as const satisfies Record<string, StoryType>;

const RADARS = { web: "WEB", mobile: "MOBILE", ia: "AI" } as const satisfies Record<string, Radar>;

export const TYPE_KEYS = Object.keys(TYPES) as (keyof typeof TYPES)[];

/** La note d'un lot d'histoires (gpt-oss-20b). */
export const notesSchema = z.object({
  notes: z.array(
    z.object({
      id: z.string(),
      importance: z.literal([0, 1, 2, 3]),
      nouveaute: z.enum(["neuf", "redite"]),
      fond: z.enum(["solide", "leger", "marketing"]),
      type: z.enum(TYPE_KEYS as [keyof typeof TYPES, ...(keyof typeof TYPES)[]]),
      radar: z.enum(["web", "mobile", "ia"]),
      technos: z.array(z.string()),
      raison: z.string(),
    }),
  ),
});

export type AiNote = z.infer<typeof notesSchema>["notes"][number];

export type StoryNote = {
  importance: number;
  novelty: Novelty;
  depth: Depth;
  type: StoryType;
  aiRadar: Radar;
  technos: string[];
};

/** Au plus 8 technos, sans doublons ni espaces en trop. */
const MAX_TECHNOS = 8;

/** Une note de l'IA, dans les valeurs de la base. */
export function toStoryNote(note: AiNote): StoryNote {
  const technos = [...new Set(note.technos.map((t) => t.trim()).filter(Boolean))].slice(0, MAX_TECHNOS);
  return {
    importance: note.importance,
    novelty: note.nouveaute === "redite" ? "REPEAT" : "NEW",
    depth: note.fond === "marketing" ? "MARKETING" : note.fond === "leger" ? "LIGHT" : "SOLID",
    type: TYPES[note.type],
    aiRadar: RADARS[note.radar],
    technos,
  };
}

/** Les cartes d'un appel (gpt-oss-120b) : ce qui s'est passé, pourquoi ça compte, le contexte. */
export const cardsSchema = z.object({
  cartes: z.array(
    z.object({
      id: z.string(),
      passe: z.string(),
      pourquoi: z.string(),
      // Une ligne pour un mot obscur, ou null s'il n'y en a pas.
      contexte: z.string().nullable(),
    }),
  ),
});

/** Une carte telle que gardée dans Story.card. */
export const storyCardSchema = z.object({
  passe: z.string().min(1),
  pourquoi: z.string().min(1),
  contexte: z.string().nullable(),
});

export type StoryCard = z.infer<typeof storyCardSchema>;

/** La carte gardée en base, si elle est complète ; sinon null (l'extrait la remplace). */
export function readStoryCard(value: unknown): StoryCard | null {
  const result = storyCardSchema.safeParse(value);
  return result.success ? result.data : null;
}

/** Le détail d'une histoire (gpt-oss-120b), écrit à sa première ouverture. */
export const detailsSchema = z.object({
  resume: z.string(),
  faits: z.array(z.object({ texte: z.string(), sources: z.array(z.number()) })),
  pourquoi: z.string(),
  glossaire: z.array(z.object({ terme: z.string(), definition: z.string() })),
});

/** Le détail tel que gardé dans Story.details, avec les sources dans l'ordre de leurs numéros. */
export const storyDetailsSchema = z.object({
  resume: z.string().min(1),
  faits: z.array(z.object({ texte: z.string().min(1), sources: z.array(z.number().int().min(1)) })),
  pourquoi: z.string().min(1),
  glossaire: z.array(z.object({ terme: z.string().min(1), definition: z.string().min(1) })),
  sources: z.array(z.object({ url: z.string(), titre: z.string(), nom: z.string() })),
  ecritLe: z.string(),
});

export type StoryDetails = z.infer<typeof storyDetailsSchema>;

export function readStoryDetails(value: unknown): StoryDetails | null {
  const result = storyDetailsSchema.safeParse(value);
  return result.success ? result.data : null;
}

/** Les écosystèmes de paquets que le code sait vérifier, nommés comme OSV les nomme. */
export const PACKAGE_ECOSYSTEMS = ["npm", "PyPI", "Packagist", "Go", "Maven", "crates.io", "RubyGems", "NuGet", "Pub"] as const;

export type PackageEcosystem = (typeof PACKAGE_ECOSYSTEMS)[number];

/** Un sujet inconnu du catalogue, préparé par gpt-oss-120b (étape 3.2). Le code vérifie tout. */
export const topicSchema = z.object({
  connu: z.boolean(),
  nom: z.string(),
  radar: z.enum(["web", "mobile", "ia"]),
  alias: z.array(z.string()),
  contexte: z.array(z.string()),
  depot: z.string().nullable(),
  paquets: z.array(z.object({ ecosysteme: z.enum(PACKAGE_ECOSYSTEMS), nom: z.string() })),
});

export type AiTopic = z.infer<typeof topicSchema>;

/** Le radar d'un sujet, dans les valeurs de la base. */
export const radarOf = (radar: AiTopic["radar"]): Radar => RADARS[radar];
