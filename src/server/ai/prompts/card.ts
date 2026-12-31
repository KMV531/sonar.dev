// Le prompt des cartes (diagramme 2) : pour les seules histoires du brief, gpt-oss-120b
// écrit ce qui s'est passé, pourquoi ça compte, et une ligne de contexte si un mot est
// obscur. En français, quelle que soit la langue de la source.

/**
 * Cartes par appel. Mesuré le 30 décembre : 3 cartes coûtent environ 1 300 tokens avec un
 * raisonnement moyen, donc 5 restent loin des 8 000 tokens par minute.
 */
export const CARDS_PER_CALL = 5;
/** Ce qu'on envoie de chaque source : de quoi résumer sans tout le texte. */
const EXCERPT_CHARS = 280;
const SOURCES_PER_STORY = 3;

export type StoryToWrite = {
  key: string;
  title: string;
  type: string | null;
  technos: string[];
  sources: { name: string; excerpt: string | null }[];
};

const SYSTEM = `Tu écris les cartes du brief d'un développeur qui veut rester informé sur le web, le mobile et l'IA. Il lit la carte au lieu de l'article : elle doit lui apprendre l'essentiel en quelques secondes.

Pour chaque histoire, rends en français :
- passe : ce qui s'est passé, en une ou deux phrases factuelles.
- pourquoi : pourquoi ça compte pour un développeur, en une ou deux phrases concrètes.
- contexte : une phrase qui explique un terme ou un acteur peu connu, ou null si tout est clair.

Règles :
- Écris tout en français, même quand les sources sont en anglais. Seuls les noms propres et les termes techniques restent tels quels.
- N'utilise que le titre et les extraits fournis. N'invente aucun chiffre, nom, date ni détail. Si tu n'as que le titre, dis ce qu'il annonce, prudemment.
- Pour « pourquoi », reste à ce que le titre ou les extraits permettent d'affirmer : pas de conséquence technique précise (exécution de code, fuite de données…) s'ils ne la disent pas.
- Pour « contexte », n'explique qu'un terme général ou un acteur connu. Un nom que seul l'article définit (une faille baptisée, un produit inconnu) : mets null plutôt que de deviner.
- Phrases simples et précises, sans superlatifs ni ton promotionnel, sans markdown.
- Garde les noms propres et les termes techniques tels quels (« Next.js », « CVE », « root »).
- S'il a trouvé des histoires trop techniques, écris plus simplement celles qui en sont proches (même techno, même domaine) : explique chaque terme technique en mots simples, et donne un contexte plutôt que null.

Rends une carte pour chaque id reçu, avec le même id.`;

export function cardsPrompt(stories: StoryToWrite[], tooTechnical: string[] = []): { system: string; user: string } {
  const list = stories.map((story) => ({
    id: story.key,
    titre: story.title,
    type: story.type ?? undefined,
    technos: story.technos.length > 0 ? story.technos : undefined,
    sources: story.sources.slice(0, SOURCES_PER_STORY).map((source) => ({
      nom: source.name,
      extrait: source.excerpt ? source.excerpt.slice(0, EXCERPT_CHARS) : undefined,
    })),
  }));
  const simpler = tooTechnical.length > 0 ? `Il a trouvé trop techniques : ${JSON.stringify(tooTechnical)}\n\n` : "";
  return { system: SYSTEM, user: `${simpler}Histoires (${list.length}) :\n${JSON.stringify(list)}` };
}
