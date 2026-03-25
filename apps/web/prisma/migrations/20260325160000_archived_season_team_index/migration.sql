-- CreateIndex
CREATE INDEX "ArchivedSeasonBatting_season_teamAbbrev_idx" ON "ArchivedSeasonBatting"("season", "teamAbbrev");

-- CreateIndex
CREATE INDEX "ArchivedSeasonPitching_season_teamAbbrev_idx" ON "ArchivedSeasonPitching"("season", "teamAbbrev");
