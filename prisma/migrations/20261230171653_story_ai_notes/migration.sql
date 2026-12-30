-- La notation de l'IA (étape 2.1) : radar lu par l'IA, technos citées, date de la note.

-- AlterTable
ALTER TABLE "Story" ADD COLUMN     "aiRadar" "Radar",
ADD COLUMN     "scoredAt" TIMESTAMP(3),
ADD COLUMN     "technos" TEXT[] DEFAULT ARRAY[]::TEXT[];

