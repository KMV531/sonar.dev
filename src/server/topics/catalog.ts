// Les sujets connus (diagramme 6), écrits à la main : un sujet du catalogue ne coûte aucun
// token. Les autres seront préparés par Groq (étape 3.2).
//
// Les alias se comparent tels qu'ils sont écrits, majuscules comprises : « React » n'est
// pas le verbe « react », ni « Rust » la rouille. Les variantes courantes sont donc listées.
// Les mots de contexte ne servent qu'aux alias ambigus (« MCP », « Swift ») : il en faut un
// dans le texte pour que l'histoire compte. Ils se comparent sans tenir compte de la casse.
// Le dépôt officiel et le paquet à surveiller arriveront avec les sources dédiées (étape 3.2).

export type CatalogTopic = { name: string; aliases: string[]; contextTerms: string[] };

const topic = (name: string, aliases: string[] = [name], contextTerms: string[] = []): CatalogTopic => ({
  name,
  aliases,
  contextTerms,
});

const AI_CONTEXT = ["AI", "IA", "LLM", "model", "modèle", "agent", "Claude", "OpenAI", "Anthropic"];

export const CATALOG: CatalogTopic[] = [
  // ─── Web ───────────────────────────────────────────────────────────
  topic("Next.js", ["Next.js", "NextJS", "Nextjs", "next.js"]),
  topic("TypeScript", ["TypeScript", "Typescript"]),
  topic("React", ["React", "React.js", "ReactJS"]),
  topic("Vue.js", ["Vue.js", "Vuejs", "Vue 3"]),
  topic("Nuxt", ["Nuxt", "Nuxt.js"]),
  topic("Svelte", ["Svelte", "SvelteKit"]),
  topic("Angular", ["Angular"]),
  topic("Astro", ["Astro"], ["framework", "JavaScript", "web", "island", "site", "Astro 5", "Astro 6"]),
  topic("Vite", ["Vite", "Vitest"]),
  topic("Tailwind CSS", ["Tailwind", "Tailwind CSS", "TailwindCSS"]),
  topic("Node.js", ["Node.js", "NodeJS", "Nodejs"]),
  topic("Deno", ["Deno"]),
  topic("Bun", ["Bun"], ["JavaScript", "TypeScript", "runtime", "npm", "Node", "Bun 1", "Bun 2", "bundler"]),
  topic("Hono", ["Hono"]),
  topic("PHP", ["PHP"]),
  topic("Laravel", ["Laravel"]),
  topic("Symfony", ["Symfony"]),
  topic("WordPress", ["WordPress", "Wordpress"]),
  topic("Vercel", ["Vercel"]),
  topic("WebAssembly", ["WebAssembly", "Wasm", "WASM"]),
  // ─── Bases de données et outils ────────────────────────────────────
  topic("PostgreSQL", ["PostgreSQL", "Postgres", "postgres", "Postgresql"]),
  topic("MySQL", ["MySQL", "MariaDB"]),
  topic("SQLite", ["SQLite"]),
  topic("Redis", ["Redis", "Valkey"]),
  topic("Prisma", ["Prisma"]),
  topic("Supabase", ["Supabase"]),
  topic("Docker", ["Docker"]),
  topic("Kubernetes", ["Kubernetes", "K8s", "k8s"]),
  // ─── Langages ──────────────────────────────────────────────────────
  topic("Python", ["Python"]),
  topic("Rust", ["Rust"], ["language", "langage", "cargo", "crate", "compiler", "Rust 1.", "memory", "unsafe", "programming"]),
  topic("Go", ["Golang", "Go"], ["golang", "programming", "language", "langage", "compiler", "goroutine", "Go 1."]),
  // ─── Mobile ────────────────────────────────────────────────────────
  topic("React Native", ["React Native"]),
  topic("Expo", ["Expo"], ["React Native", "app", "mobile", "SDK", "EAS"]),
  topic("Flutter", ["Flutter", "Dart"]),
  topic("Swift", ["Swift", "SwiftUI"], ["iOS", "Apple", "Xcode", "SwiftUI", "macOS", "language", "langage", "compiler", "app", "Swift 5", "Swift 6"]),
  topic("Kotlin", ["Kotlin", "Jetpack Compose"]),
  topic("Android", ["Android"]),
  topic("iOS", ["iOS", "iPadOS"]),
  // ─── IA ────────────────────────────────────────────────────────────
  topic("MCP", ["MCP", "Model Context Protocol"], ["protocol", "protocole", "server", "serveur", "tool", "outil", "Gemini", ...AI_CONTEXT]),
  topic("Claude", ["Claude", "Anthropic"]),
  topic("OpenAI", ["OpenAI", "ChatGPT", "Codex"]),
  topic("Gemini", ["Gemini"], ["Google", "DeepMind", ...AI_CONTEXT]),
  topic("Agents IA", ["AI agent", "AI agents", "agentic", "Agentic"]),
  topic("LLM", ["LLM", "LLMs"]),
];

/** Tes sujets de départ (validés le 30 décembre 2026). */
export const DEFAULT_TOPICS = ["Next.js", "TypeScript", "React", "PostgreSQL", "Vercel", "WordPress", "PHP", "MCP"];

/** Un sujet du catalogue, par son nom ou un de ses alias, sans tenir compte de la casse. */
export function findInCatalog(name: string): CatalogTopic | undefined {
  const wanted = name.trim().toLowerCase();
  return CATALOG.find(
    (entry) => entry.name.toLowerCase() === wanted || entry.aliases.some((alias) => alias.toLowerCase() === wanted),
  );
}
