-- CreateEnum
CREATE TYPE "Radar" AS ENUM ('WEB', 'MOBILE', 'AI');

-- CreateEnum
CREATE TYPE "BriefSize" AS ENUM ('SHORT', 'NORMAL', 'LARGE');

-- CreateEnum
CREATE TYPE "ReadingLevel" AS ENUM ('SIMPLE', 'NORMAL');

-- CreateEnum
CREATE TYPE "SourceType" AS ENUM ('RSS', 'GITHUB_RELEASES', 'HACKERNEWS', 'REDDIT', 'LOBSTERS', 'DEVTO', 'ARXIV', 'OSV');

-- CreateEnum
CREATE TYPE "SourceKind" AS ENUM ('OFFICIAL', 'COMMUNITY', 'BLOG');

-- CreateEnum
CREATE TYPE "StoryType" AS ENUM ('VULNERABILITY', 'MAJOR_RELEASE', 'RELEASE', 'ANNOUNCEMENT', 'NEW_MODEL', 'REWRITE', 'POLICY', 'TOOL', 'ANALYSIS', 'TUTORIAL', 'DISCUSSION');

-- CreateEnum
CREATE TYPE "Novelty" AS ENUM ('NEW', 'REPEAT');

-- CreateEnum
CREATE TYPE "Depth" AS ENUM ('SOLID', 'LIGHT', 'MARKETING');

-- CreateEnum
CREATE TYPE "StoryStage" AS ENUM ('MATURING', 'SCORED', 'IN_BRIEF');

-- CreateEnum
CREATE TYPE "MatchedBy" AS ENUM ('RULES', 'AI');

-- CreateEnum
CREATE TYPE "UserStoryStatus" AS ENUM ('SEEN', 'KEPT', 'DISMISSED');

-- CreateEnum
CREATE TYPE "DismissReason" AS ENUM ('ALREADY_KNEW', 'NOT_INTERESTING', 'TOO_TECHNICAL', 'MARKETING');

-- CreateEnum
CREATE TYPE "AlertType" AS ENUM ('VULNERABILITY', 'MAJOR_RELEASE', 'BIG_NEWS');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastSeenAt" TIMESTAMP(3),
    "briefSize" "BriefSize" NOT NULL DEFAULT 'NORMAL',
    "readingLevel" "ReadingLevel" NOT NULL DEFAULT 'NORMAL',
    "radars" "Radar"[] DEFAULT ARRAY['WEB', 'MOBILE', 'AI']::"Radar"[],
    "alertVulnerability" BOOLEAN NOT NULL DEFAULT true,
    "alertMajorRelease" BOOLEAN NOT NULL DEFAULT true,
    "alertBigNews" BOOLEAN NOT NULL DEFAULT false,
    "quietHours" BOOLEAN NOT NULL DEFAULT true,
    "criticalAtNight" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Topic" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aliases" TEXT[],
    "contextTerms" TEXT[],
    "preparedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Topic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PushSubscription" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Source" (
    "id" TEXT NOT NULL,
    "radar" "Radar" NOT NULL,
    "type" "SourceType" NOT NULL,
    "identifier" TEXT NOT NULL,
    "kind" "SourceKind" NOT NULL,
    "trust" DOUBLE PRECISION NOT NULL,
    "topicId" TEXT,
    "etag" TEXT,
    "errorCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Source_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Item" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "storyId" TEXT,
    "url" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "excerpt" TEXT,
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "points" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Story" (
    "id" TEXT NOT NULL,
    "radar" "Radar" NOT NULL,
    "title" TEXT NOT NULL,
    "firstSeenAt" TIMESTAMP(3) NOT NULL,
    "sourcesCount" INTEGER NOT NULL DEFAULT 1,
    "stage" "StoryStage" NOT NULL DEFAULT 'MATURING',
    "type" "StoryType",
    "importance" INTEGER,
    "novelty" "Novelty",
    "depth" "Depth",
    "score" DOUBLE PRECISION,
    "card" JSONB,
    "details" JSONB,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Story_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoryTopic" (
    "storyId" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "matchedBy" "MatchedBy" NOT NULL,

    CONSTRAINT "StoryTopic_pkey" PRIMARY KEY ("storyId","topicId")
);

-- CreateTable
CREATE TABLE "UserStory" (
    "userId" TEXT NOT NULL,
    "storyId" TEXT NOT NULL,
    "status" "UserStoryStatus" NOT NULL,
    "reason" "DismissReason",
    "note" TEXT,
    "keptAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserStory_pkey" PRIMARY KEY ("userId","storyId")
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "storyId" TEXT NOT NULL,
    "type" "AlertType" NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "openedAt" TIMESTAMP(3),

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyStat" (
    "date" DATE NOT NULL,
    "collected" INTEGER NOT NULL DEFAULT 0,
    "stories" INTEGER NOT NULL DEFAULT 0,
    "inBrief" INTEGER NOT NULL DEFAULT 0,
    "alerts" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DailyStat_pkey" PRIMARY KEY ("date")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Topic_userId_name_key" ON "Topic"("userId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "PushSubscription_endpoint_key" ON "PushSubscription"("endpoint");

-- CreateIndex
CREATE INDEX "Source_topicId_idx" ON "Source"("topicId");

-- CreateIndex
CREATE UNIQUE INDEX "Source_type_identifier_key" ON "Source"("type", "identifier");

-- CreateIndex
CREATE UNIQUE INDEX "Item_url_key" ON "Item"("url");

-- CreateIndex
CREATE INDEX "Item_sourceId_idx" ON "Item"("sourceId");

-- CreateIndex
CREATE INDEX "Item_storyId_idx" ON "Item"("storyId");

-- CreateIndex
CREATE INDEX "Story_stage_firstSeenAt_idx" ON "Story"("stage", "firstSeenAt");

-- CreateIndex
CREATE INDEX "StoryTopic_topicId_idx" ON "StoryTopic"("topicId");

-- CreateIndex
CREATE INDEX "UserStory_storyId_idx" ON "UserStory"("storyId");

-- CreateIndex
CREATE INDEX "Alert_storyId_idx" ON "Alert"("storyId");

-- CreateIndex
CREATE UNIQUE INDEX "Alert_userId_storyId_key" ON "Alert"("userId", "storyId");

-- AddForeignKey
ALTER TABLE "Topic" ADD CONSTRAINT "Topic_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PushSubscription" ADD CONSTRAINT "PushSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Source" ADD CONSTRAINT "Source_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryTopic" ADD CONSTRAINT "StoryTopic_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryTopic" ADD CONSTRAINT "StoryTopic_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserStory" ADD CONSTRAINT "UserStory_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserStory" ADD CONSTRAINT "UserStory_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;
