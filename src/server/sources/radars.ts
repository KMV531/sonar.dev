import type { SourceKind } from "@/generated/prisma/enums";

import type { SourceDefinition } from "./types";

// Les sources des trois radars, validées le 25 décembre 2026 (toutes testées ce jour-là).
// Écartés : Reddit (fermé aux requêtes anonymes), Anthropic, Mistral et Meta AI (pas de
// flux), Mozilla Hacks (trop rare), Vercel changelog (trop bavard).

/** La confiance de départ, avant que tes retours ne l'ajustent (diagramme 2). */
export const TRUST_BY_KIND: Record<SourceKind, number> = {
  OFFICIAL: 1,
  COMMUNITY: 0.7,
  BLOG: 0.5,
};

const rss = (radar: SourceDefinition["radar"], name: string, identifier: string, kind: SourceKind = "OFFICIAL"): SourceDefinition => ({
  type: "RSS",
  identifier,
  name,
  radar,
  kind,
});

export const RADAR_SOURCES: SourceDefinition[] = [
  // ─── Web (14) ──────────────────────────────────────────────────────
  { type: "HACKERNEWS", identifier: "front_page", name: "Hacker News", radar: "WEB", kind: "COMMUNITY" },
  { type: "LOBSTERS", identifier: "hottest", name: "Lobsters", radar: "WEB", kind: "COMMUNITY" },
  { type: "DEVTO", identifier: "top=7", name: "dev.to", radar: "WEB", kind: "COMMUNITY" },
  { type: "GITHUB_ADVISORIES", identifier: "critical,high", name: "Avis de sécurité GitHub", radar: "WEB", kind: "OFFICIAL" },
  rss("WEB", "Next.js", "https://nextjs.org/feed.xml"),
  rss("WEB", "React", "https://react.dev/rss.xml"),
  rss("WEB", "Node.js", "https://nodejs.org/en/feed/blog.xml"),
  rss("WEB", "TypeScript", "https://devblogs.microsoft.com/typescript/feed/"),
  rss("WEB", "Chrome for Developers", "https://developer.chrome.com/static/blog/feed.xml"),
  rss("WEB", "WebKit", "https://webkit.org/feed/"),
  rss("WEB", "PHP", "https://www.php.net/feed.atom"),
  rss("WEB", "WordPress", "https://wordpress.org/news/feed/"),
  rss("WEB", "Deno", "https://deno.com/feed"),
  rss("WEB", "Bun", "https://bun.sh/rss.xml"),

  // ─── Mobile (9) ────────────────────────────────────────────────────
  rss("MOBILE", "Android Developers", "https://android-developers.googleblog.com/feeds/posts/default"),
  rss("MOBILE", "Apple Developer", "https://developer.apple.com/news/rss/news.rss"),
  rss("MOBILE", "Swift.org", "https://www.swift.org/atom.xml"),
  rss("MOBILE", "Kotlin", "https://blog.jetbrains.com/kotlin/feed/"),
  rss("MOBILE", "React Native", "https://reactnative.dev/blog/rss.xml"),
  rss("MOBILE", "Expo", "https://expo.dev/blog/rss.xml"),
  // Le blog de Flutter est à l'arrêt depuis juillet 2026 : ses versions stables à la place.
  { type: "GITHUB_RELEASES", identifier: "flutter/flutter", name: "Flutter", radar: "MOBILE", kind: "OFFICIAL" },
  {
    type: "HACKERNEWS",
    identifier: "search:iOS|SwiftUI|Xcode|App Store",
    name: "Hacker News · iOS",
    radar: "MOBILE",
    kind: "COMMUNITY",
  },
  {
    type: "HACKERNEWS",
    identifier: "search:Android|Kotlin|Jetpack Compose|Flutter|React Native",
    name: "Hacker News · Android",
    radar: "MOBILE",
    kind: "COMMUNITY",
  },

  // ─── IA (11) ───────────────────────────────────────────────────────
  {
    type: "HACKERNEWS",
    identifier: "search:LLM|GPT|OpenAI|Anthropic|Claude|Gemini|Llama|Mistral|DeepSeek|Qwen",
    name: "Hacker News · IA",
    radar: "AI",
    kind: "COMMUNITY",
  },
  rss("AI", "OpenAI", "https://openai.com/news/rss.xml"),
  rss("AI", "Google DeepMind", "https://deepmind.google/blog/rss.xml"),
  rss("AI", "Google AI", "https://blog.google/technology/ai/rss/"),
  rss("AI", "Hugging Face", "https://huggingface.co/blog/feed.xml"),
  rss("AI", "Ollama", "https://ollama.com/blog/rss.xml"),
  { type: "ARXIV", identifier: "cat:cs.CL OR cat:cs.AI", name: "arXiv", radar: "AI", kind: "BLOG" },
  rss("AI", "Simon Willison", "https://simonwillison.net/atom/everything/", "BLOG"),
  rss("AI", "Latent Space", "https://www.latent.space/feed", "BLOG"),
  rss("AI", "Interconnects", "https://www.interconnects.ai/feed", "BLOG"),
  rss("AI", "Import AI", "https://importai.substack.com/feed", "BLOG"),
];
