import type { PreparedTopic } from "@/server/topics/prepare";

// Ce que la section « Tes sujets » affiche, sans base ni réseau : partagé par la page, ses
// composants et ses server actions.

export type TopicSetting = {
  id: string;
  name: string;
  aliases: string[];
  contextTerms: string[];
  /** Ce que sonar suit pour lui, en clair : « Versions de vercel/next.js »… */
  watches: string[];
  /** Vrai s'il a un dépôt, un paquet ou un flux officiel. */
  official: boolean;
  storiesThisWeek: number;
};

export type TopicsSettings = {
  /** Ceux dont sonar suit aussi les versions, les failles ou le flux officiel. */
  watched: TopicSetting[];
  /** Ceux qui n'ont que les actus : radars et recherche Hacker News. */
  newsOnly: TopicSetting[];
  /** Des sujets du catalogue que tu ne suis pas encore. */
  suggestions: string[];
};

const quoted = (term: string) => `«\u00a0${term}\u00a0»`;

const NAME_ONLY_REASON: Record<NonNullable<PreparedTopic["reason"]>, string> = {
  unknown: "Groq ne le connaît pas",
  quota: "le quota de Groq est atteint",
  error: "Groq n\u2019a pas donné de réponse lisible",
};

/** Le message après un ajout : ce que sonar suivra, et ce que la vérification a écarté. */
export function addedMessage(prepared: PreparedTopic): string {
  const name = quoted(prepared.name);
  if (prepared.via === "name") {
    const reason = prepared.reason ? NAME_ONLY_REASON[prepared.reason] : "";
    return `${name} ajouté avec son seul nom (${reason}) : sonar suivra les actus. Tu peux compléter ses alias.`;
  }
  const followed = [
    prepared.repo && `versions de ${prepared.repo}`,
    prepared.packages.length > 0 && `failles de ${prepared.packages.map((pkg) => pkg.slice(pkg.indexOf(":") + 1)).join(", ")}`,
    prepared.feed && "ses annonces de version",
  ].filter(Boolean);
  const what =
    followed.length > 0 ? `Suivi en plus des actus : ${followed.join(", ")}.` : "Pas de dépôt officiel : sonar suivra les actus.";
  const rejected = prepared.rejected.length > 0 ? ` Écarté à la vérification : ${prepared.rejected.join(", ")}.` : "";
  return `${name} ajouté. ${what}${rejected} Ses 7 derniers jours arrivent au prochain passage de la collecte.`;
}

/** Les sources dédiées d'un sujet, en clair. */
export function watchLabels(topic: {
  repo: string | null;
  packages: string[];
  feed: string | null;
  hnTerms: string[];
}): string[] {
  const labels: string[] = [];
  if (topic.repo) labels.push(`Versions de ${topic.repo}`);
  if (topic.packages.length > 0) {
    const names = topic.packages.map((pkg) => {
      const colon = pkg.indexOf(":");
      return `${pkg.slice(colon + 1)} (${pkg.slice(0, colon)})`;
    });
    labels.push(`Failles de ${names.join(", ")}`);
  }
  if (topic.feed) {
    let host = topic.feed;
    try {
      host = new URL(topic.feed).hostname.replace(/^www\./, "");
    } catch {}
    labels.push(`Versions annoncées sur ${host}`);
  }
  if (topic.hnTerms.length > 0) labels.push(`Hacker News : ${topic.hnTerms.map(quoted).join(", ")}`);
  return labels;
}

/** « Next, nextjs » → ["Next", "nextjs"] : une liste tapée à la main, séparée par des virgules. */
export function splitTerms(text: string): string[] {
  return text
    .split(",")
    .map((term) => term.trim())
    .filter(Boolean);
}
