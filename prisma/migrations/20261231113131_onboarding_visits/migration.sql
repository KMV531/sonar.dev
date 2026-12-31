-- Le premier lancement et la vue « Depuis ta dernière visite » (étape 3.3).

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "onboardedAt" TIMESTAMP(3),
ADD COLUMN     "previousVisitAt" TIMESTAMP(3);


-- Le compte qui existe déjà a fait ses choix (sujets de départ, Réglages) : il n'est pas
-- renvoyé vers /bienvenue, qui reste ouvert pour les revoir.
UPDATE "User" SET "onboardedAt" = now() WHERE "onboardedAt" IS NULL;
