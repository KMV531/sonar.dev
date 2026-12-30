// Le prompt d'un sujet inconnu du catalogue (diagramme 6) : gpt-oss-120b propose ses alias,
// ses mots de contexte, son dépôt et ses paquets, une seule fois. L'IA propose, le code
// vérifie (server/topics/prepare.ts) : un dépôt ou un paquet introuvable est écarté.

import { PACKAGE_ECOSYSTEMS } from "@/server/ai/schemas";

const SYSTEM = `Tu prépares un sujet de veille pour un développeur web, mobile et IA. Il a tapé le nom d'une techno, d'un outil, d'un langage, d'un service ou d'un thème qu'il veut suivre. sonar repérera les articles qui en parlent, dans des titres et des extraits presque toujours en anglais.

Rends :
- connu : true si tu sais avec certitude de quoi il s'agit, false sinon. Si false, laisse les listes vides et depot à null.
- nom : son nom usuel, avec la bonne casse (« LangChain », « Three.js »). Le même sujet, jamais un autre.
- radar : web, mobile ou ia, selon le domaine où il compte le plus.
- alias : de 1 à 6 façons de l'écrire dans un titre d'article, majuscules comprises (« Three.js », « ThreeJS »). Seulement des variantes de son nom : pas une expression qui en contient déjà une (« LangChain SDK », « Drizzle ORM library »), jamais un mot générique qui désigne aussi autre chose.
- contexte : seulement si un alias est un mot courant ou ambigu (« Bun », « Swift », « Go ») : de 3 à 10 mots qui, dans le même texte, confirment qu'on parle bien de lui. Sinon, une liste vide.
- depot : son dépôt GitHub officiel, « owner/repo », celui où sont publiées ses versions. null s'il n'en a pas ou si tu n'es pas sûr.
- paquets : ses paquets officiels principaux, de 0 à 3, ceux qu'un développeur installe et dont les failles de sécurité compteraient, chacun avec son écosystème (${PACKAGE_ECOSYSTEMS.join(", ")}) et son nom exact dans ce registre. Par exemple « drizzle-orm » sur npm pour Drizzle, « langchain » sur PyPI et sur npm pour LangChain. Une liste vide pour un service, une API du navigateur ou un thème.

Règles :
- N'invente rien : le dépôt et chaque paquet seront vérifiés sur GitHub et dans leur registre, et écartés s'ils n'existent pas.
- Un thème large (« agents IA ») n'a ni dépôt ni paquet.`;

export function topicPrompt(name: string): { system: string; user: string } {
  return { system: SYSTEM, user: `Sujet tapé : ${name}` };
}
