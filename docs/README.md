# sonar.dev : la documentation

sonar est un outil de **veille technologique** pour rester informé sur le **web, le mobile et l'IA**, y compris sur ce que tu n'aurais jamais pensé à chercher. C'est une application sombre, installable (PWA), qui te prépare chaque jour un **brief** : les 10 à 15 histoires qui valent ton temps, chacune déjà résumée.

Trois **radars** (Web, Mobile, IA) tournent dès le premier lancement. Toutes les 30 minutes, sonar collecte des sources gratuites, élimine le bruit, regroupe les doublons, fait noter l'importance de chaque histoire par une IA, et écrit une carte de trois lignes pour celles qu'il retient. Ce qui touche **tes sujets** (une techno, une stack ou un thème comme MCP, que tu choisis) passe en premier, et c'est la seule chose qui peut t'envoyer une notification. Tout le reste reste visible, marqué « culture générale » : c'est justement ce que tu n'aurais pas vu ailleurs.

Si tu t'absentes plusieurs semaines, la vue **« Depuis ta dernière visite »** te rattrape en 15 histoires. Ce qui t'a appris quelque chose va dans ton **carnet**.

Tout tourne sur des **offres gratuites, sans carte bancaire**. Quand un quota est atteint, le service se met en pause, il ne facture jamais.

> Ce dossier contient la conception. Le code a commencé avec l'étape 0 (voir plus bas).

---

## Le vocabulaire

| Mot | Ce que c'est | Dans le code |
|---|---|---|
| **Radar** | Un des trois domaines surveillés : Web, Mobile, IA. Chacun a ses sources. | `radar` sur `Source` et `Story` |
| **Tes sujets** | Ce que tu veux suivre de près : une techno (Next.js), une stack, ou un thème (MCP). Tu en ajoutes depuis les réglages ou avec ⌘K. | `Topic` |
| **Culture générale** | Une histoire importante qui ne touche pas tes sujets. Elle reste dans le brief. | `Story` sans `StoryTopic` |
| **Article** | Un élément collecté : titre, extrait, votes. Jamais le texte entier. | `Item` |
| **Histoire** | Plusieurs articles qui parlent de la même chose. C'est ce que tu vois. | `Story` |
| **Brief** | La page d'accueil : *Aujourd'hui*, *Cette semaine*, *Depuis ta dernière visite* | `features/brief` |
| **Carte** | Les trois lignes d'une histoire : ce qui s'est passé, pourquoi ça compte, le contexte | `Story.card` |
| **Détail** | La page d'une histoire, écrite à la première ouverture : pour toi, pour comprendre, sources | `Story.details` |
| **Retours** | « Garder » et « Pas pour moi » (je le savais déjà, pas intéressant, trop technique, pub). Ils ajustent le tri. | `UserStory` |
| **Carnet** | Les histoires gardées, mois par mois, avec tes notes. Il s'exporte en Markdown. | `UserStory` avec `KEPT` |
| **⌘K** | La palette : retrouver une histoire ou une note du carnet, ou suivre un sujet. Sans IA, donc sans token. | `/api/search` |
| **Préparer un sujet** | Trouver ses alias, ses mots de contexte et son dépôt officiel : depuis le catalogue pour un sujet connu, sinon avec un appel à Groq vérifié par le code | `server/topics/` |
| **Entonnoir** | La suite d'étapes qui fait passer, par exemple, 4 900 articles à 12 histoires | `server/ranking/` |
| **Maturation** | L'attente de quelques heures pour qu'une discussion accumule ses votes | `server/ranking/maturation.ts` |
| **Sources dédiées** | Les sources d'un de tes sujets : les versions de son dépôt, les failles de ses paquets (OSV), les annonces de version de son flux officiel, une recherche Hacker News | `server/topics/sources.ts` |
| **Rattrapage** | Les 7 derniers jours d'une source nouvelle, lus au passage suivant de la collecte : au premier lancement, ou pour un sujet ajouté. Pas de tâche à part | `server/collection/store.ts` |

---

## La stack

| Brique | Rôle | Offre gratuite |
|---|---|---|
| **Next.js 16**, shadcn, Tailwind 4 | L'interface, la palette ⌘K, le détail des histoires | Vercel Hobby |
| **Inngest** | Lance et relance tout ce qui tourne sans toi : collecte, tri, cartes, alertes. Les fonctions tournent sur Vercel | 50 000 exécutions par mois |
| **Neon** + Prisma 7 | La base Postgres | 1 Go, 100 heures de calcul par mois |
| **Groq** | `gpt-oss-20b` note l'importance, `gpt-oss-120b` écrit les cartes et les détails, et prépare les sujets inconnus | Quotas journaliers par modèle |
| **Better Auth** | La connexion : e-mail, mot de passe, et un code par e-mail pour confirmer l'adresse ou changer de mot de passe | Open source |
| **Resend** | L'envoi de ces codes | 100 e-mails par jour, 3 000 par mois |
| **Web Push** | Les notifications, signées avec des clés VAPID | Gratuit |

La règle de répartition : **si tu attends la réponse, c'est une page, une route ou une server action. Sinon, c'est une fonction Inngest.** Les deux tournent sur Vercel.

---

## Les diagrammes

Ils sont dans [`designs/`](designs/). Ce sont des pages HTML : ouvre-les dans un navigateur, par exemple avec un double-clic. Elles chargent leurs polices depuis Google Fonts ; hors ligne, une police système les remplace.

| # | Fichier | Ce qu'il montre | À lire si tu veux savoir… |
|---|---|---|---|
| 1 | [Architecture](designs/01-architecture.html) | Les services, ce qui tourne où, le budget gratuit | …comment les morceaux se parlent |
| 2 | [Entonnoir](designs/02-entonnoir.html) | Les étapes du tri, la formule du score, le choix du brief, ce qu'on envoie à l'IA, les réglages de départ | …pourquoi le brief ne prend pas « tout et n'importe quoi » |
| 3 | [Acteurs](designs/03-acteurs.html) | Tes actions et celles des tâches de fond | …qui fait quoi |
| 4 | [Entités](designs/04-entites.html) | Les 10 tables, leurs liens, leur durée de vie | …ce qu'on stocke |
| 5 | [Collecte](designs/05-collecte.html) | Un passage de collecte pas à pas, et une journée type | …ce qui se passe toutes les 30 minutes |
| 6 | [Ajouter un sujet](designs/06-sujets.html) | La palette ⌘K sans IA, puis l'ajout d'un sujet : catalogue ou Groq, vérification, sources dédiées lues sur 7 jours | …comment sonar apprend un nouveau sujet |
| 7 | [Arborescence](designs/07-arborescence.html) | Les dossiers du code, les URL, les variables d'environnement | …où ranger un fichier |

**La maquette** de l'interface est sur claude.ai : https://claude.ai/artifact/S1dhMDBTfzTNEL56fginDJ. Sa version 0.3 montre 7 écrans, cliquables en mode Play :
1. le premier lancement ;
2. le brief ;
3. une histoire ;
4. la palette ⌘K ;
5. le carnet ;
6. les réglages et tes sujets ;
7. la version mobile.

Elle est privée : pour la montrer à quelqu'un, partage-la depuis sa page.

Chaque diagramme indique en haut sa version et sa date. Les chiffres qu'on y trouve sont des exemples ou des estimations, et c'est signalé là où ils apparaissent.

---

## Les décisions qui structurent tout

- **Découvrir, pas seulement suivre.** Trois radars fixes au lieu de sujets à créer : sonar te montre ce qui compte, même ce que tu ne savais pas chercher.
- **Tes sujets servent de loupe, pas de filtre.** Ce qui les touche passe devant et peut t'alerter ; le reste reste visible comme culture générale.
- **Une seule liste de sujets.** Pas de « sites » à part : si ton site tourne sur WordPress, tu suis WordPress et PHP. Une techno, une stack ou un thème s'ajoutent de la même façon.
- **Le résumé est dans la carte.** Tu apprends en lisant le brief ; la source n'est qu'à un clic si tu veux creuser.
- **Les notifications sont rares.** Seulement une faille ou une version majeure qui touche tes sujets, sauf si tu actives les grosses annonces.
- **Pas de doublon avec Google.** ⌘K ne pose pas de question à l'IA : pour comprendre une notion générale, Google ou un chat IA font mieux. L'IA de sonar sert à ce qu'il est seul à faire : résumer l'actualité et l'expliquer dans son contexte (« Pour comprendre »).
- **100 % gratuit, sans carte bancaire nulle part.** C'est pour ça que les cartes ne sont écrites que pour les histoires retenues, et qu'un sujet n'est préparé par l'IA qu'une fois, et seulement s'il n'est pas dans le catalogue.
- **Inngest plutôt que Trigger.dev.** Fin 2026, Trigger.dev exige une carte bancaire pour déployer, même sur l'offre gratuite. Inngest n'en demande pas, et ses fonctions tournent dans l'app, sur Vercel.
- **Pas de Reddit pour l'instant.** Depuis 2026, il refuse les requêtes anonymes, même en RSS. Les discussions viennent de Hacker News (avec des recherches par thème pour le mobile et l'IA), de Lobsters et de dev.to.
- **Le tri passe avant l'IA.** Le filtre de base et la maturation éliminent l'essentiel des articles avant le moindre appel à Groq.
- **L'IA propose, le code vérifie, toi tu décides.**
- **Le code est en anglais, l'interface et les URL en français.**

---

## Ce qui reste à valider

| Point | Proposition actuelle |
|---|---|
| Taille du brief | Normal : 10 à 15 histoires par jour (court et large disponibles) |
| Sujets de départ | Next.js, TypeScript, React, PostgreSQL, Vercel, WordPress, PHP, MCP (validés le 30 décembre 2026) |
| Équilibre | Au moins 2 histoires par radar, tes sujets au plus la moitié du brief |
| Heures calmes | Pas de push entre 22 h et 8 h, sauf une faille critique si « même la nuit » est activé (il l'est au départ) |
| Tâche de nuit | À 3 h : compteurs et purge |
| Connexion | E-mail et mot de passe. Une session dure 90 jours et se prolonge quand tu reviens, au plus une fois par jour : elle expire donc 89 à 90 jours après ta dernière visite. Seule l'adresse de `ALLOWED_EMAIL` peut créer le compte |
| Langue | Cartes et détails en français, quelle que soit la langue de la source |

Et à vérifier au début de l'étape 0 :

- les **vrais quotas Groq** du compte, visibles dans la console Groq : la notation de 400 histoires par jour en utilise une bonne part ;
- les **push sur iPhone**, qui ne marchent que si la PWA est installée sur l'écran d'accueil ;
- l'offre **Vercel Hobby**, réservée à un usage personnel et non commercial.

---

## Les étapes

| Étape | Contenu |
|---|---|
| **0. Socle** | shadcn et le thème sombre, Prisma et Neon avec le schéma du diagramme 4, connexion Better Auth, premier test de Trigger.dev avec Prisma (remplacé par Inngest à l'étape 1.2) |
| **1. Collecte et brief brut** | Les sources des trois radars, le filtre de base, la maturation, le regroupement en histoires, un premier brief trié par votes |
| **2. IA** | Notes d'importance par lots, cartes des histoires retenues, détail à l'ouverture |
| **3. Tes sujets** | 3.1 : catalogue et repérage des sujets, bonus dans le score. 3.2 : Réglages « Tes sujets », préparation d'un sujet inconnu, sources dédiées. 3.3 : premier lancement `/bienvenue` (radars, sujets, taille du brief), radars et taille dans Réglages, vue « Depuis ta dernière visite » (après plus d'un jour d'absence, 15 histoires) |
| **4. PWA et alertes** | 4.1 : installation (manifeste, icônes, réglages iPhone). 4.2 : service worker et push, section « Alertes » de Réglages (activer, tester, couper), `send-alerts` après les cartes sur faille ou version majeure de tes sujets (source officielle, 24 h, heures calmes dans ton fuseau, une alerte par histoire). 4.3 : les cinq interrupteurs des alertes dans Réglages, l'étape « Quand te déranger ? » de `/bienvenue` (qui peut activer les notifications), les grosses annonces de tes radars (notées 3, nouvelles, reprises ailleurs), chaque test et chaque regroupement sonnent |
| **5. Carnet et ⌘K** | 5.1 : Garder et Pas pour moi (avec ou sans raison, Annuler), dans le brief et sur une histoire ; la confiance des sources qui écrivent l'article ; tes 8 derniers retours en exemples pour la note, tes histoires trop techniques pour écrire plus simplement. 5.2 : le carnet `/carnet` (mois par mois dans ton fuseau, filtres par radar, notes, Retirer du carnet avec Annuler, export Markdown). 5.3 : la palette ⌘K (⌘K ou Ctrl+K, ou la barre du haut) : retrouver une histoire ou une note du carnet dans Postgres sans IA (début de mot, sans accents), suivre un sujet, aller à une page. 5.4 : la tâche de nuit `nightly` (3 h 15 UTC) : les compteurs de la veille dans `DailyStat`, puis la purge selon les durées de vie du diagramme 4, carnet jamais purgé |
