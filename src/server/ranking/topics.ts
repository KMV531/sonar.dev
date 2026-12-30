// Ce qui touche tes sujets (diagramme 2) : un article d'une de ses sources officielles (ses
// versions, ses failles, son flux), un alias dans le titre ou l'extrait, avec un mot de
// contexte si l'alias est ambigu, ou une techno citée par l'IA. Fonctions pures.

export type TopicRule = { id: string; name: string; aliases: string[]; contextTerms: string[] };
export type TopicMatch = { topicId: string; matchedBy: "SOURCE" | "RULES" | "AI" };

export type CompiledTopic = {
  id: string;
  /** Les alias tels qu'écrits, majuscules comprises. */
  aliases: RegExp;
  /** Les mêmes, sans tenir compte de la casse : pour les technos citées par l'IA. */
  aliasesAnyCase: RegExp;
  /** Au moins un de ces mots, si le sujet en a : sinon un alias ambigu ne suffit pas. */
  context: RegExp | null;
};

const WORD_CHAR = /[\p{L}\p{N}]/u;

/**
 * Un terme en entier, au pluriel près : pas collé à une lettre ou un chiffre, de chaque côté
 * qui en est un. « Go 1. » trouve « Go 1.24 », « server » trouve « servers », « AI » ne
 * trouve pas « said ».
 */
function termsPattern(terms: string[], flags: string): RegExp | null {
  const parts = terms
    .map((term) => term.trim())
    .filter(Boolean)
    .map((term) => {
      const body = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
      const start = WORD_CHAR.test(term[0]) ? "(?<![\\p{L}\\p{N}])" : "";
      const end = WORD_CHAR.test(term[term.length - 1]) ? "s?(?![\\p{L}\\p{N}])" : "";
      return `${start}${body}${end}`;
    });
  return parts.length > 0 ? new RegExp(parts.join("|"), flags) : null;
}

export function compileTopic(rule: TopicRule): CompiledTopic | null {
  const names = [...new Set([rule.name, ...rule.aliases])];
  const aliases = termsPattern(names, "u");
  const aliasesAnyCase = termsPattern(names, "iu");
  if (!aliases || !aliasesAnyCase) return null;
  return { id: rule.id, aliases, aliasesAnyCase, context: termsPattern(rule.contextTerms, "iu") };
}

/**
 * Les sujets touchés par une histoire, d'après ses sources, ses titres, ses extraits et ses
 * technos. `sourceTopicIds` : les sujets dont une source officielle a apporté un article.
 */
export function matchTopics(
  input: { texts: string[]; technos: string[]; sourceTopicIds?: string[] },
  topics: CompiledTopic[],
): TopicMatch[] {
  const text = input.texts.filter(Boolean).join("\n");
  const technos = input.technos.join("\n");
  const fromSources = new Set(input.sourceTopicIds ?? []);
  const matches: TopicMatch[] = [];
  for (const topic of topics) {
    if (fromSources.has(topic.id)) {
      // « core v3.5.48 » vient du dépôt de Vue.js : c'est Vue.js, même sans son nom.
      matches.push({ topicId: topic.id, matchedBy: "SOURCE" });
    } else if (topic.aliases.test(text) && (!topic.context || topic.context.test(text) || topic.context.test(technos))) {
      matches.push({ topicId: topic.id, matchedBy: "RULES" });
    } else if (input.technos.some((techno) => topic.aliasesAnyCase.test(techno))) {
      // L'IA a lu l'histoire : pas besoin de mot de contexte.
      matches.push({ topicId: topic.id, matchedBy: "AI" });
    }
  }
  return matches;
}
