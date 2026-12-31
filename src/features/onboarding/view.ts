// Le premier lancement (/bienvenue), comme la maquette « Bienvenue » : les sujets proposés,
// par radar. Tous viennent du catalogue : les choisir ne coûte aucun token.

export const ONBOARDING_GROUPS: { label: string; names: string[] }[] = [
  {
    label: "Web",
    names: [
      "Next.js",
      "TypeScript",
      "React",
      "Vue.js",
      "Svelte",
      "Tailwind CSS",
      "Node.js",
      "Bun",
      "PostgreSQL",
      "Prisma",
      "Vercel",
      "PHP",
      "Laravel",
      "WordPress",
      "Docker",
      "Python",
      "Rust",
      "Go",
    ],
  },
  { label: "Mobile", names: ["React Native", "Expo", "Flutter", "Swift", "Kotlin", "Android", "iOS"] },
  { label: "IA", names: ["MCP", "Agents IA", "LLM", "Claude", "OpenAI", "Gemini"] },
];

export type OnboardingResult =
  | { tone: "error"; message: string }
  | {
      tone: "ok";
      radars: string[];
      topics: string[];
      /** Ce qu'il faut savoir sur les sujets ajoutés : préparés par Groq, gardés avec leur nom… */
      notes: string[];
      /** Les sources dédiées à tes sujets : versions, failles, flux, recherches HN. */
      dedicatedSources: number;
      /** Le brief d'aujourd'hui avec ces réglages. */
      brief: { total: number; topics: number };
    };
