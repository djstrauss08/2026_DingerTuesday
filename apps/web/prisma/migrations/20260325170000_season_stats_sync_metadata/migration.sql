-- AlterTable
ALTER TABLE "ArchivedSeasonBatting" ADD COLUMN "lastSyncedAt" DATETIME;
ALTER TABLE "ArchivedSeasonBatting" ADD COLUMN "syncRunId" TEXT;

-- AlterTable
ALTER TABLE "ArchivedSeasonPitching" ADD COLUMN "lastSyncedAt" DATETIME;
ALTER TABLE "ArchivedSeasonPitching" ADD COLUMN "syncRunId" TEXT;

-- CreateIndex
CREATE INDEX "ArchivedSeasonBatting_season_lastSyncedAt_idx" ON "ArchivedSeasonBatting"("season", "lastSyncedAt");

-- CreateIndex
CREATE INDEX "ArchivedSeasonPitching_season_lastSyncedAt_idx" ON "ArchivedSeasonPitching"("season", "lastSyncedAt");
