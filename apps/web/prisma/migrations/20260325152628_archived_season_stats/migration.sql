-- CreateTable
CREATE TABLE "ArchivedSeasonBatting" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "season" INTEGER NOT NULL,
    "fangraphsId" INTEGER NOT NULL,
    "mlbamPlayerId" TEXT,
    "playerName" TEXT NOT NULL,
    "teamAbbrev" TEXT NOT NULL,
    "age" INTEGER,
    "games" INTEGER NOT NULL DEFAULT 0,
    "pa" INTEGER NOT NULL DEFAULT 0,
    "ab" INTEGER NOT NULL DEFAULT 0,
    "h" INTEGER NOT NULL DEFAULT 0,
    "hr" INTEGER NOT NULL DEFAULT 0,
    "rbi" INTEGER NOT NULL DEFAULT 0,
    "bb" INTEGER NOT NULL DEFAULT 0,
    "so" INTEGER NOT NULL DEFAULT 0,
    "avg" REAL NOT NULL DEFAULT 0,
    "obp" REAL NOT NULL DEFAULT 0,
    "slg" REAL NOT NULL DEFAULT 0,
    "iso" REAL NOT NULL DEFAULT 0,
    "woba" REAL,
    "wrcPlus" REAL,
    "babip" REAL,
    "hrPerPa" REAL,
    "source" TEXT NOT NULL DEFAULT 'fangraphs_pybaseball',
    "importedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ArchivedSeasonPitching" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "season" INTEGER NOT NULL,
    "fangraphsId" INTEGER NOT NULL,
    "mlbamPlayerId" TEXT,
    "playerName" TEXT NOT NULL,
    "teamAbbrev" TEXT NOT NULL,
    "age" INTEGER,
    "games" INTEGER NOT NULL DEFAULT 0,
    "gamesStarted" INTEGER,
    "wins" INTEGER,
    "losses" INTEGER,
    "saves" INTEGER,
    "holds" INTEGER,
    "ip" REAL,
    "tbf" INTEGER,
    "ha" INTEGER,
    "hr" INTEGER NOT NULL DEFAULT 0,
    "bb" INTEGER NOT NULL DEFAULT 0,
    "so" INTEGER NOT NULL DEFAULT 0,
    "era" REAL,
    "whip" REAL,
    "hrPer9" REAL,
    "k9" REAL,
    "bb9" REAL,
    "xera" REAL,
    "fip" REAL,
    "xfip" REAL,
    "source" TEXT NOT NULL DEFAULT 'fangraphs_pybaseball',
    "importedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "ArchivedSeasonBatting_season_mlbamPlayerId_idx" ON "ArchivedSeasonBatting"("season", "mlbamPlayerId");

-- CreateIndex
CREATE INDEX "ArchivedSeasonBatting_season_fangraphsId_idx" ON "ArchivedSeasonBatting"("season", "fangraphsId");

-- CreateIndex
CREATE UNIQUE INDEX "ArchivedSeasonBatting_season_fangraphsId_key" ON "ArchivedSeasonBatting"("season", "fangraphsId");

-- CreateIndex
CREATE INDEX "ArchivedSeasonPitching_season_mlbamPlayerId_idx" ON "ArchivedSeasonPitching"("season", "mlbamPlayerId");

-- CreateIndex
CREATE INDEX "ArchivedSeasonPitching_season_fangraphsId_idx" ON "ArchivedSeasonPitching"("season", "fangraphsId");

-- CreateIndex
CREATE UNIQUE INDEX "ArchivedSeasonPitching_season_fangraphsId_key" ON "ArchivedSeasonPitching"("season", "fangraphsId");
