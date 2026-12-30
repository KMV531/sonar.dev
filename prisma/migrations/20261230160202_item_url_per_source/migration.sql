-- Une URL est unique par source, plus dans toute la table : la même URL vue sur Hacker
-- News et dans un flux RSS donne deux articles, rangés ensuite dans la même histoire.

-- DropIndex
DROP INDEX "Item_sourceId_idx";

-- DropIndex
DROP INDEX "Item_url_key";

-- CreateIndex
CREATE INDEX "Item_url_idx" ON "Item"("url");

-- CreateIndex
CREATE UNIQUE INDEX "Item_sourceId_url_key" ON "Item"("sourceId", "url");

-- Avec l'URL unique dans toute la table, les votes d'une discussion HN pouvaient atterrir
-- sur l'article RSS de la même URL. Seules les discussions ont des votes.
UPDATE "Item" SET points = NULL
WHERE points IS NOT NULL
  AND "sourceId" IN (SELECT id FROM "Source" WHERE type NOT IN ('HACKERNEWS', 'LOBSTERS', 'DEVTO', 'REDDIT'));
