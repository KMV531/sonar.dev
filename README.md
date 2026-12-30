# sonar.dev

Un outil de veille technologique personnel pour rester informé sur le **web, le mobile et l'IA**. Chaque jour, sonar prépare un **brief** de 10 à 15 histoires déjà résumées, met en avant ce qui touche **tes sujets** (une techno, une stack ou un thème comme MCP), et ne t'envoie une notification que pour une faille ou une version majeure qui te concerne.

Next.js 16 (PWA) sur Vercel, tâches de fond avec Inngest, Postgres sur Neon, IA avec Groq. Le tout sur des offres gratuites.

## Où en est le projet

Les étapes 0 et 1 sont faites : la collecte tourne toutes les 30 minutes, les articles sont triés en histoires, et le brief brut s'affiche sur `/`. Prochaine étape : l'IA, pour noter les histoires et écrire leurs cartes. Tout est expliqué dans [`docs/README.md`](docs/README.md) :

- le vocabulaire et les décisions ;
- les 7 diagrammes de conception ;
- le lien vers la maquette ;
- ce qui reste à valider ;
- les étapes de développement.

## Lancer le projet en local

Il faut un projet [Neon](https://neon.tech) et un compte [Resend](https://resend.com), gratuits tous les deux. Copie `.env.example` en `.env` et remplis-le : chaque variable y est expliquée. Sans elles, l'app refuse de démarrer et dit laquelle manque.

```bash
npm install          # génère aussi le client Prisma
npm run db:migrate   # crée ou met à jour les tables dans Neon
npm run dev
```

Puis ouvre [http://localhost:3000](http://localhost:3000).

Les autres commandes :

| Commande | Rôle |
|---|---|
| `npm test` | lance les tests Vitest une fois (`npm run test:watch` pour les relancer à chaque modification) |
| `npm run lint` | vérifie le code avec ESLint |
| `npm run build` | construit la version de production, comme le fera Vercel |
| `npm run db:studio` | ouvre Prisma Studio pour regarder les tables dans le navigateur |
| `npm run sources:check` | interroge pour de vrai les 34 sources des radars et dit lesquelles répondent (jamais lancé par `npm test`) |
| `npm run inngest:dev` | lance l'Inngest Dev Server sur [http://localhost:8288](http://localhost:8288), à côté de `npm run dev`. Il trouve les fonctions de fond dans `/api/inngest` ; le bouton « Invoke » en lance une à la main. Sans compte ni clé |
