-- Les sources dédiées à tes sujets (étape 3.2) : le radar, le dépôt, les paquets et le flux
-- d'un sujet, et les histoires reliées par ces sources.

-- AlterEnum
ALTER TYPE "MatchedBy" ADD VALUE 'SOURCE';

-- AlterTable
ALTER TABLE "Topic" ADD COLUMN     "feed" TEXT,
ADD COLUMN     "packages" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "radar" "Radar" NOT NULL DEFAULT 'WEB',
ADD COLUMN     "repo" TEXT;

