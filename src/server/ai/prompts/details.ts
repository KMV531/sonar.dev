// Le prompt du détail (étape 2.3) : à la première ouverture d'une histoire, gpt-oss-120b
// écrit la fiche du Lecteur à partir des textes de ses sources, numérotées pour être citées.

export type SourceToCite = {
  /** Le numéro cité dans le texte : [1], [2]… */
  n: number;
  name: string;
  title: string;
  /** Le texte de l'article lu à l'ouverture, sinon l'extrait gardé à la collecte. */
  text: string | null;
};

const SYSTEM = `Tu écris la fiche détaillée d'une histoire pour un développeur qui veut rester informé sur le web, le mobile et l'IA. Il a déjà lu un résumé de deux lignes : la fiche lui donne les faits et ce qu'il faut pour les comprendre.

Rends en français :
- resume : le chapeau, deux ou trois phrases qui disent l'essentiel.
- faits : ce qui s'est passé, de 2 à 4 faits, une phrase chacun, avec les numéros des sources qui les donnent.
- pourquoi : pourquoi ça compte pour un développeur, en deux ou trois phrases concrètes.
- glossaire : de 0 à 3 termes techniques ou acteurs à expliquer, chacun en une phrase simple.

Règles :
- Écris tout en français, même quand les sources sont en anglais. Seuls les noms propres et les termes techniques restent tels quels.
- Les faits, le résumé et « pourquoi » ne viennent que des textes fournis : n'invente aucun chiffre, nom, date ni détail. Si les textes sont minces, écris moins de faits plutôt que d'en deviner.
- Cite par leur numéro les sources qui donnent chaque fait. N'utilise que les numéros reçus.
- Le glossaire peut s'appuyer sur des connaissances générales, mais seulement pour définir un terme, jamais pour ajouter un fait sur l'histoire. Un nom que seul l'article définit : laisse-le de côté.
- Phrases simples et précises, sans superlatifs ni ton promotionnel, sans markdown.
- S'il a trouvé des histoires trop techniques et que celle-ci en est proche (même techno, même domaine) : écris plus simplement, explique chaque terme technique, et mets-les dans le glossaire.`;

export function detailsPrompt(title: string, sources: SourceToCite[], tooTechnical: string[] = []): { system: string; user: string } {
  const list = sources.map((source) => ({
    n: source.n,
    source: source.name,
    titre: source.title,
    texte: source.text ?? undefined,
  }));
  return {
    system: SYSTEM,
    user: `${tooTechnical.length > 0 ? `Il a trouvé trop techniques : ${JSON.stringify(tooTechnical)}\n\n` : ""}Histoire : ${title}\n\nSources :\n${JSON.stringify(list)}\n\nRends la fiche en français.`,
  };
}
