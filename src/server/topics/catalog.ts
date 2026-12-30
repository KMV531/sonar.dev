import type { Radar } from "@/generated/prisma/enums";

// Les sujets connus (diagramme 6), écrits à la main : un sujet du catalogue ne coûte aucun
// token. Les autres sont préparés par Groq, puis vérifiés (prepare.ts).
//
// Les alias se comparent tels qu'ils sont écrits, majuscules comprises : « React » n'est
// pas le verbe « react », ni « Rust » la rouille. Les variantes courantes sont donc listées.
// Les mots de contexte ne servent qu'aux alias ambigus (« MCP », « Swift ») : il en faut un
// dans le texte pour que l'histoire compte. Ils se comparent sans tenir compte de la casse.
//
// Les sources dédiées (étape 3.2), vérifiées le 30 décembre 2026 :
// - le dépôt officiel, pour ses versions. Seulement s'il publie de vraies versions : Expo,
//   Supabase ou Vercel n'y publient que leurs petits paquets, Docker y mêle ceux de moby ;
// - les paquets, pour leurs failles (OSV), sous la forme « écosystème:nom » ;
// - un flux officiel, pour un sujet sans dépôt utile (PostgreSQL : son dépôt n'a que des tags).
//   Seules ses annonces de version sont gardées (rss.ts, VERSIONS_ONLY).

export type CatalogTopic = {
  name: string;
  aliases: string[];
  contextTerms: string[];
  radar: Radar;
  /** « owner/repo », tel que l'API GitHub le nomme aujourd'hui. */
  repo: string | null;
  packages: string[];
  feed: string | null;
};

type Extra = { context?: string[]; repo?: string; packages?: string[]; feed?: string };

const entry =
  (radar: Radar) =>
  (name: string, aliases: string[] = [name], extra: Extra = {}): CatalogTopic => ({
    name,
    aliases,
    contextTerms: extra.context ?? [],
    radar,
    repo: extra.repo ?? null,
    packages: extra.packages ?? [],
    feed: extra.feed ?? null,
  });
const web = entry("WEB");
const mobile = entry("MOBILE");
const ai = entry("AI");

const AI_CONTEXT = ["AI", "IA", "LLM", "model", "modèle", "agent", "Claude", "OpenAI", "Anthropic"];

export const CATALOG: CatalogTopic[] = [
  // ─── Web ───────────────────────────────────────────────────────────
  web("Next.js", ["Next.js", "NextJS", "Nextjs", "next.js"], { repo: "vercel/next.js", packages: ["npm:next"] }),
  web("TypeScript", ["TypeScript", "Typescript"], { repo: "microsoft/TypeScript", packages: ["npm:typescript"] }),
  web("React", ["React", "React.js", "ReactJS"], {
    repo: "react/react",
    // Le dernier : celui des React Server Components, touché par les failles de 2025.
    packages: ["npm:react", "npm:react-dom", "npm:react-server-dom-webpack"],
  }),
  web("Vue.js", ["Vue.js", "Vuejs", "Vue 3"], { repo: "vuejs/core", packages: ["npm:vue"] }),
  web("Nuxt", ["Nuxt", "Nuxt.js"], { repo: "nuxt/nuxt", packages: ["npm:nuxt"] }),
  web("Svelte", ["Svelte", "SvelteKit"], { repo: "sveltejs/svelte", packages: ["npm:svelte", "npm:@sveltejs/kit"] }),
  web("Angular", ["Angular"], { repo: "angular/angular", packages: ["npm:@angular/core"] }),
  web("Astro", ["Astro"], {
    context: ["framework", "JavaScript", "web", "island", "site", "Astro 5", "Astro 6"],
    repo: "withastro/astro",
    packages: ["npm:astro"],
  }),
  web("Vite", ["Vite", "Vitest"], { repo: "vitejs/vite", packages: ["npm:vite"] }),
  web("Tailwind CSS", ["Tailwind", "Tailwind CSS", "TailwindCSS"], {
    repo: "tailwindlabs/tailwindcss",
    packages: ["npm:tailwindcss"],
  }),
  web("Node.js", ["Node.js", "NodeJS", "Nodejs"], { repo: "nodejs/node" }),
  web("Deno", ["Deno"], { repo: "denoland/deno" }),
  web("Bun", ["Bun"], {
    context: ["JavaScript", "TypeScript", "runtime", "npm", "Node", "Bun 1", "Bun 2", "bundler"],
    repo: "oven-sh/bun",
  }),
  web("Hono", ["Hono"], { repo: "honojs/hono", packages: ["npm:hono"] }),
  web("PHP", ["PHP"], { repo: "php/php-src" }),
  web("Laravel", ["Laravel"], { repo: "laravel/framework", packages: ["Packagist:laravel/framework"] }),
  web("Symfony", ["Symfony"], { repo: "symfony/symfony", packages: ["Packagist:symfony/symfony"] }),
  web("WordPress", ["WordPress", "Wordpress"]),
  web("Vercel", ["Vercel"]),
  web("WebAssembly", ["WebAssembly", "Wasm", "WASM"]),
  // ─── Bases de données et outils ────────────────────────────────────
  web("PostgreSQL", ["PostgreSQL", "Postgres", "postgres", "Postgresql"], {
    feed: "https://www.postgresql.org/news.rss",
  }),
  web("MySQL", ["MySQL", "MariaDB"]),
  web("SQLite", ["SQLite"]),
  web("Redis", ["Redis", "Valkey"], { repo: "redis/redis" }),
  web("Prisma", ["Prisma"], { repo: "prisma/orm", packages: ["npm:prisma", "npm:@prisma/client"] }),
  web("Supabase", ["Supabase"], { packages: ["npm:@supabase/supabase-js"] }),
  web("Docker", ["Docker"], { packages: ["Go:github.com/docker/docker"] }),
  web("Kubernetes", ["Kubernetes", "K8s", "k8s"], { repo: "kubernetes/kubernetes", packages: ["Go:k8s.io/kubernetes"] }),
  // ─── Langages ──────────────────────────────────────────────────────
  web("Python", ["Python"], { repo: "python/cpython" }),
  web("Rust", ["Rust"], {
    context: ["language", "langage", "cargo", "crate", "compiler", "Rust 1.", "memory", "unsafe", "programming"],
    repo: "rust-lang/rust",
  }),
  web("Go", ["Golang", "Go"], {
    context: ["golang", "programming", "language", "langage", "compiler", "goroutine", "Go 1."],
    repo: "golang/go",
    // La bibliothèque standard, telle qu'OSV la nomme.
    packages: ["Go:stdlib"],
  }),
  // ─── Mobile ────────────────────────────────────────────────────────
  mobile("React Native", ["React Native"], { repo: "react/react-native", packages: ["npm:react-native"] }),
  mobile("Expo", ["Expo"], { context: ["React Native", "app", "mobile", "SDK", "EAS"], packages: ["npm:expo"] }),
  mobile("Flutter", ["Flutter", "Dart"], { repo: "flutter/flutter" }),
  mobile("Swift", ["Swift", "SwiftUI"], {
    context: ["iOS", "Apple", "Xcode", "SwiftUI", "macOS", "language", "langage", "compiler", "app", "Swift 5", "Swift 6"],
    repo: "swiftlang/swift",
  }),
  mobile("Kotlin", ["Kotlin", "Jetpack Compose"], {
    repo: "JetBrains/kotlin",
    packages: ["Maven:org.jetbrains.kotlin:kotlin-stdlib"],
  }),
  mobile("Android", ["Android"]),
  mobile("iOS", ["iOS", "iPadOS"]),
  // ─── IA ────────────────────────────────────────────────────────────
  ai("MCP", ["MCP", "Model Context Protocol"], {
    context: ["protocol", "protocole", "server", "serveur", "tool", "outil", "Gemini", ...AI_CONTEXT],
    // Les versions de la spécification, datées (2026-07-28…), et les deux SDK officiels.
    repo: "modelcontextprotocol/modelcontextprotocol",
    packages: ["npm:@modelcontextprotocol/sdk", "PyPI:mcp"],
  }),
  ai("Claude", ["Claude", "Anthropic"]),
  ai("OpenAI", ["OpenAI", "ChatGPT", "Codex"]),
  ai("Gemini", ["Gemini"], { context: ["Google", "DeepMind", ...AI_CONTEXT] }),
  ai("Agents IA", ["AI agent", "AI agents", "agentic", "Agentic"]),
  ai("LLM", ["LLM", "LLMs"]),
];

/** Tes sujets de départ (validés le 30 décembre 2026). */
export const DEFAULT_TOPICS = ["Next.js", "TypeScript", "React", "PostgreSQL", "Vercel", "WordPress", "PHP", "MCP"];

/** Les suggestions de Réglages, celles que tu ne suis pas encore (d'après la maquette). */
export const SUGGESTED_TOPICS = ["Laravel", "Tailwind CSS", "Bun", "Rust", "React Native", "Prisma", "Agents IA", "Docker"];

/** Un sujet du catalogue, par son nom ou un de ses alias, sans tenir compte de la casse. */
export function findInCatalog(name: string): CatalogTopic | undefined {
  const wanted = name.trim().toLowerCase();
  return CATALOG.find(
    (entry) => entry.name.toLowerCase() === wanted || entry.aliases.some((alias) => alias.toLowerCase() === wanted),
  );
}
