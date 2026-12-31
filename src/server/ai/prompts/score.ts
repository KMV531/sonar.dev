// Le prompt de notation (diagramme 2) : gpt-oss-20b lit le titre, l'extrait et la source de
// chaque histoire, par lots, et dit si un développeur doit le savoir. Tes derniers retours
// (« Garder », « Pas pour moi ») lui sont donnés en exemples (étape 5.1).

import type { Verdict } from "@/server/feedback/rules";

/**
 * Histoires par appel. Mesuré le 30 décembre avec le raisonnement « medium » : un lot de 20
 * dépassait 4 000 tokens de réponse et frôlait la limite de 8 000 tokens par minute. À 10,
 * il reste autour de 3 000 tokens au total.
 */
export const NOTES_BATCH_SIZE = 10;
/** L'extrait envoyé est raccourci : le titre porte l'essentiel. */
const EXCERPT_CHARS = 200;

export type StoryToNote = { key: string; title: string; excerpt: string | null; source: string };

const SYSTEM = `Tu tries l'actualité pour un développeur qui veut rester informé sur le web, le mobile et l'IA, y compris hors de sa stack.{{topics}}

Pour chaque histoire, rends :
- importance, de 0 à 3 : un développeur doit-il le savoir ?
  3 : à savoir absolument. C'est rare, une histoire sur dix au plus : faille exploitable dans un outil très répandu, version majeure d'un outil très utilisé, nouveau modèle d'IA de premier plan, nouvelle règle qui oblige beaucoup de développeurs à changer quelque chose.
  2 : utile à savoir : une vraie nouvelle technique, un outil ou une version notable, une analyse solide.
  1 : anecdotique, très spécialisé, polémique, histoire d'entreprise ou opinion.
  0 : hors sujet pour un développeur, ou du bruit.
- nouveaute : « neuf », ou « redite » si c'est du déjà connu ou une énième variation.
- fond : « solide », « leger », ou « marketing » si c'est surtout la promotion d'un produit ou d'une entreprise. Une opinion ou une histoire personnelle est « leger », pas « marketing ».
- type, un seul :
  faille : une vulnérabilité de sécurité, exploitable ou corrigée. Pas un bug ordinaire ni une polémique.
  version_majeure : une version dont le premier numéro change (2.0, 17.0). version : toute autre version.
  annonce : un produit, un service ou une décision d'entreprise.
  nouveau_modele : la sortie d'un nouveau modèle d'IA. Pas un incident ni une critique d'un modèle existant.
  reecriture : un projet réécrit, dans un autre langage ou sur une autre base.
  regle : une loi, une règle de store ou de plateforme.
  outil : un nouvel outil ou une bibliothèque.
  analyse : une étude, un retour d'expérience, une explication de fond.
  tuto : un guide pratique.
  discussion : une opinion, un débat, une polémique, une histoire personnelle.
- radar : web, mobile ou ia, celui dont l'histoire parle le plus.
- technos : les technos, langages, frameworks, produits ou protocoles cités par leur nom, tels qu'on les écrit (« Next.js », « PostgreSQL », « MCP »), au plus 5, vide s'il n'y en a pas. Pas de mots génériques comme « sécurité », « performance », « API » ou « code ».
- raison : une phrase en français, 15 mots au plus.

Ses derniers retours, s'il y en a, disent ce qu'il veut. Pour une histoire du même genre :
- « gardé » : elle compte pour lui, ne la note pas plus bas ;
- « déjà su » : il le savait, c'est une redite pour lui ;
- « pas intéressant » ou « pas pour moi » : note-la un cran plus bas ;
- « marketing » : son fond est « marketing » ;
- « trop technique » : ne change rien à la note, seule l'écriture changera.
Un retour vaut pour un genre d'histoire proche, pas pour tout ce qui partage un mot.

Rends une note pour chaque id reçu, avec le même id.`;

export function notesPrompt(
  stories: StoryToNote[],
  topics: string[],
  examples: { title: string; verdict: Verdict }[] = [],
): { system: string; user: string } {
  const topicsLine = topics.length > 0 ? `\nSes sujets : ${topics.join(", ")}.` : "";
  const list = stories.map((story) => ({
    id: story.key,
    titre: story.title,
    extrait: story.excerpt ? story.excerpt.slice(0, EXCERPT_CHARS) : "",
    source: story.source,
  }));
  const feedback =
    examples.length > 0
      ? `Ses derniers retours :\n${JSON.stringify(examples.map((example) => ({ titre: example.title, retour: example.verdict })))}\n\n`
      : "";
  return {
    system: SYSTEM.replace("{{topics}}", topicsLine),
    user: `${feedback}Histoires (lot de ${list.length}) :\n${JSON.stringify(list)}`,
  };
}
