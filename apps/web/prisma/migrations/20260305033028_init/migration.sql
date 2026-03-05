-- CreateTable
CREATE TABLE "CacheEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "key" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "fetchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    "ttlSeconds" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "CachedGame" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "homeTeamId" TEXT NOT NULL,
    "homeTeamName" TEXT NOT NULL,
    "homeTeamAbbrev" TEXT NOT NULL,
    "awayTeamId" TEXT NOT NULL,
    "awayTeamName" TEXT NOT NULL,
    "awayTeamAbbrev" TEXT NOT NULL,
    "venueId" TEXT NOT NULL,
    "venueName" TEXT NOT NULL,
    "venueParkFactor" REAL,
    "status" TEXT NOT NULL,
    "homePitcherId" TEXT,
    "homePitcherName" TEXT,
    "homePitcherThrows" TEXT,
    "awayPitcherId" TEXT,
    "awayPitcherName" TEXT,
    "awayPitcherThrows" TEXT,
    "fetchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "CachedHitter" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "playerName" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "teamName" TEXT NOT NULL,
    "teamAbbrev" TEXT NOT NULL,
    "opponentId" TEXT NOT NULL,
    "opponentName" TEXT NOT NULL,
    "opponentAbbrev" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "gameTime" TEXT NOT NULL,
    "bats" TEXT NOT NULL,
    "opposingPitcherId" TEXT,
    "opposingPitcherName" TEXT,
    "opposingPitcherThrows" TEXT,
    "seasonHr" INTEGER NOT NULL DEFAULT 0,
    "seasonPa" INTEGER NOT NULL DEFAULT 0,
    "seasonHrPerPa" REAL NOT NULL DEFAULT 0,
    "seasonIso" REAL NOT NULL DEFAULT 0,
    "seasonSlg" REAL NOT NULL DEFAULT 0,
    "seasonAvg" REAL NOT NULL DEFAULT 0,
    "recentHr" INTEGER,
    "recentPa" INTEGER,
    "recentHrPerPa" REAL,
    "recentIso" REAL,
    "recentDays" INTEGER,
    "splitIsoVsHand" REAL,
    "venueName" TEXT NOT NULL,
    "venueParkFactor" REAL,
    "fetchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    CONSTRAINT "CachedHitter_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "CachedGame" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OddsSnapshot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "marketType" TEXT NOT NULL DEFAULT 'PLAYER_HOME_RUN',
    "bestBook" TEXT,
    "bestPrice" INTEGER,
    "bestImpliedProb" REAL,
    "booksJson" TEXT,
    "previousPrice" INTEGER,
    "movementDir" TEXT,
    "isStale" BOOLEAN NOT NULL DEFAULT false,
    "lastUpdated" DATETIME,
    "fetchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OddsSnapshot_playerId_date_fkey" FOREIGN KEY ("playerId", "date") REFERENCES "CachedHitter" ("playerId", "date") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CachedPlayerDetail" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "playerName" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "teamName" TEXT NOT NULL,
    "teamAbbrev" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    "bats" TEXT NOT NULL,
    "throws" TEXT NOT NULL,
    "gameId" TEXT,
    "opponentId" TEXT,
    "opponentName" TEXT,
    "opponentAbbrev" TEXT,
    "gameTime" TEXT,
    "venueId" TEXT,
    "venueName" TEXT,
    "venueParkFactor" REAL,
    "opposingPitcherId" TEXT,
    "opposingPitcherName" TEXT,
    "opposingPitcherThrows" TEXT,
    "seasonStatsJson" TEXT NOT NULL,
    "recentStatsJson" TEXT,
    "splitsJson" TEXT,
    "fetchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "SystemStats" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'system',
    "lastSlateRefresh" DATETIME,
    "lastHittersRefresh" DATETIME,
    "lastOddsRefresh" DATETIME,
    "cacheHits" INTEGER NOT NULL DEFAULT 0,
    "cacheMisses" INTEGER NOT NULL DEFAULT 0,
    "totalRequests" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "CacheEntry_key_key" ON "CacheEntry"("key");

-- CreateIndex
CREATE INDEX "CacheEntry_key_idx" ON "CacheEntry"("key");

-- CreateIndex
CREATE INDEX "CacheEntry_expiresAt_idx" ON "CacheEntry"("expiresAt");

-- CreateIndex
CREATE INDEX "CachedGame_date_idx" ON "CachedGame"("date");

-- CreateIndex
CREATE INDEX "CachedGame_expiresAt_idx" ON "CachedGame"("expiresAt");

-- CreateIndex
CREATE INDEX "CachedHitter_date_idx" ON "CachedHitter"("date");

-- CreateIndex
CREATE INDEX "CachedHitter_gameId_idx" ON "CachedHitter"("gameId");

-- CreateIndex
CREATE INDEX "CachedHitter_playerId_idx" ON "CachedHitter"("playerId");

-- CreateIndex
CREATE INDEX "CachedHitter_expiresAt_idx" ON "CachedHitter"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "CachedHitter_playerId_date_key" ON "CachedHitter"("playerId", "date");

-- CreateIndex
CREATE INDEX "OddsSnapshot_playerId_date_idx" ON "OddsSnapshot"("playerId", "date");

-- CreateIndex
CREATE INDEX "OddsSnapshot_fetchedAt_idx" ON "OddsSnapshot"("fetchedAt");

-- CreateIndex
CREATE INDEX "CachedPlayerDetail_playerId_idx" ON "CachedPlayerDetail"("playerId");

-- CreateIndex
CREATE INDEX "CachedPlayerDetail_date_idx" ON "CachedPlayerDetail"("date");

-- CreateIndex
CREATE INDEX "CachedPlayerDetail_expiresAt_idx" ON "CachedPlayerDetail"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "CachedPlayerDetail_playerId_date_key" ON "CachedPlayerDetail"("playerId", "date");
