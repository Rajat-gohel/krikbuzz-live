-- Bring the original production database up to the current Prisma schema.
-- This migration is additive: it preserves existing users, matches, balls,
-- predictions and chat messages. Defaults backfill newly required columns.
BEGIN;

-- Extend existing tables first.
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "avatarUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "bio" TEXT,
  ADD COLUMN IF NOT EXISTS "favoriteTeam" TEXT,
  ADD COLUMN IF NOT EXISTS "favoritePlayer" TEXT,
  ADD COLUMN IF NOT EXISTS "notifPreferences" JSONB,
  ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "lastLoginAt" TIMESTAMP(3);

ALTER TABLE "Match"
  ADD COLUMN IF NOT EXISTS "teamALogo" TEXT,
  ADD COLUMN IF NOT EXISTS "teamBLogo" TEXT,
  ADD COLUMN IF NOT EXISTS "format" TEXT NOT NULL DEFAULT 'T20',
  ADD COLUMN IF NOT EXISTS "category" TEXT NOT NULL DEFAULT 'international',
  ADD COLUMN IF NOT EXISTS "seriesName" TEXT,
  ADD COLUMN IF NOT EXISTS "venue" TEXT,
  ADD COLUMN IF NOT EXISTS "maxOvers" INTEGER NOT NULL DEFAULT 20,
  ADD COLUMN IF NOT EXISTS "currentInnings" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "target" INTEGER,
  ADD COLUMN IF NOT EXISTS "tossWinner" TEXT,
  ADD COLUMN IF NOT EXISTS "tossDecision" TEXT,
  ADD COLUMN IF NOT EXISTS "winner" TEXT,
  ADD COLUMN IF NOT EXISTS "resultText" TEXT,
  ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'local',
  ADD COLUMN IF NOT EXISTS "externalId" TEXT,
  ADD COLUMN IF NOT EXISTS "scheduledAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "completedAt" TIMESTAMP(3);

ALTER TABLE "Ball"
  ADD COLUMN IF NOT EXISTS "strikerName" TEXT,
  ADD COLUMN IF NOT EXISTS "nonStrikerName" TEXT,
  ADD COLUMN IF NOT EXISTS "bowlerName" TEXT,
  ADD COLUMN IF NOT EXISTS "dismissedName" TEXT,
  ADD COLUMN IF NOT EXISTS "eventTag" TEXT;

-- Team and player directory.
CREATE TABLE IF NOT EXISTS "Team" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "shortName" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'international',
  "country" TEXT,
  "color" TEXT NOT NULL DEFAULT '#10b981',
  "logoUrl" TEXT,
  "ranking" INTEGER,
  "coach" TEXT,
  "captain" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Player" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "teamId" TEXT NOT NULL,
  "teamName" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'Batter',
  "battingStyle" TEXT NOT NULL DEFAULT 'Right-hand bat',
  "bowlingStyle" TEXT,
  "country" TEXT,
  "jerseyNo" INTEGER,
  "basePrice" DOUBLE PRECISION NOT NULL DEFAULT 8.5,
  "avatarUrl" TEXT,
  "isCaptain" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Player_pkey" PRIMARY KEY ("id")
);

-- Match predictions and chat reactions.
CREATE TABLE IF NOT EXISTS "MatchPrediction" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "matchId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "selection" TEXT NOT NULL,
  "points" INTEGER NOT NULL DEFAULT 0,
  "scored" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MatchPrediction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ChatReaction" (
  "id" TEXT NOT NULL,
  "messageId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "emoji" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChatReaction_pkey" PRIMARY KEY ("id")
);

-- User preferences and match engagement.
CREATE TABLE IF NOT EXISTS "UserFavorite" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserFavorite_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "MatchBookmark" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "matchId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MatchBookmark_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "MatchReminder" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "matchId" TEXT NOT NULL,
  "remindAt" TIMESTAMP(3) NOT NULL,
  "sent" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MatchReminder_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Notification" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "type" TEXT NOT NULL DEFAULT 'info',
  "matchId" TEXT,
  "read" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "UserActivity" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserActivity_pkey" PRIMARY KEY ("id")
);

-- Quiz and daily challenge system.
CREATE TABLE IF NOT EXISTS "QuizQuestion" (
  "id" TEXT NOT NULL,
  "question" TEXT NOT NULL,
  "options" JSONB NOT NULL,
  "correctOption" INTEGER NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'General',
  "difficulty" TEXT NOT NULL DEFAULT 'medium',
  "points" INTEGER NOT NULL DEFAULT 10,
  "explanation" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "QuizQuestion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "QuizAttempt" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "questionId" TEXT NOT NULL,
  "selectedOption" INTEGER NOT NULL,
  "isCorrect" BOOLEAN NOT NULL,
  "pointsEarned" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "QuizAttempt_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "DailyChallenge" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "challengeType" TEXT NOT NULL DEFAULT 'prediction',
  "targetCount" INTEGER NOT NULL DEFAULT 1,
  "points" INTEGER NOT NULL DEFAULT 25,
  "activeDate" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DailyChallenge_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ChallengeCompletion" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "challengeId" TEXT NOT NULL,
  "points" INTEGER NOT NULL DEFAULT 0,
  "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChallengeCompletion_pkey" PRIMARY KEY ("id")
);

-- Fantasy teams and admin audit trail.
CREATE TABLE IF NOT EXISTS "FantasyTeam" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "matchId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "playerIds" JSONB NOT NULL,
  "captainId" TEXT NOT NULL,
  "viceCaptainId" TEXT NOT NULL,
  "totalPoints" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FantasyTeam_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AdminAuditLog" (
  "id" TEXT NOT NULL,
  "adminId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT,
  "details" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ExternalMatchCache" (
  "key" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "info" JSONB,
  "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ExternalMatchCache_pkey" PRIMARY KEY ("key")
);

-- Unique and lookup indexes.
CREATE UNIQUE INDEX IF NOT EXISTS "Team_name_key" ON "Team"("name");
CREATE INDEX IF NOT EXISTS "Player_teamId_idx" ON "Player"("teamId");
CREATE INDEX IF NOT EXISTS "Player_teamName_idx" ON "Player"("teamName");
CREATE INDEX IF NOT EXISTS "Player_role_idx" ON "Player"("role");

CREATE UNIQUE INDEX IF NOT EXISTS "MatchPrediction_userId_matchId_type_key"
  ON "MatchPrediction"("userId", "matchId", "type");
CREATE INDEX IF NOT EXISTS "MatchPrediction_matchId_type_idx" ON "MatchPrediction"("matchId", "type");
CREATE INDEX IF NOT EXISTS "MatchPrediction_userId_points_idx" ON "MatchPrediction"("userId", "points");

CREATE UNIQUE INDEX IF NOT EXISTS "ChatReaction_messageId_userId_emoji_key"
  ON "ChatReaction"("messageId", "userId", "emoji");
CREATE INDEX IF NOT EXISTS "ChatReaction_messageId_idx" ON "ChatReaction"("messageId");

CREATE UNIQUE INDEX IF NOT EXISTS "UserFavorite_userId_entityType_entityId_key"
  ON "UserFavorite"("userId", "entityType", "entityId");
CREATE INDEX IF NOT EXISTS "UserFavorite_userId_entityType_idx" ON "UserFavorite"("userId", "entityType");

CREATE UNIQUE INDEX IF NOT EXISTS "MatchBookmark_userId_matchId_key" ON "MatchBookmark"("userId", "matchId");
CREATE INDEX IF NOT EXISTS "MatchBookmark_userId_idx" ON "MatchBookmark"("userId");

CREATE UNIQUE INDEX IF NOT EXISTS "MatchReminder_userId_matchId_key" ON "MatchReminder"("userId", "matchId");
CREATE INDEX IF NOT EXISTS "MatchReminder_remindAt_sent_idx" ON "MatchReminder"("remindAt", "sent");

CREATE INDEX IF NOT EXISTS "Notification_userId_read_createdAt_idx"
  ON "Notification"("userId", "read", "createdAt");
CREATE INDEX IF NOT EXISTS "UserActivity_userId_createdAt_idx" ON "UserActivity"("userId", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "QuizQuestion_question_key" ON "QuizQuestion"("question");
CREATE UNIQUE INDEX IF NOT EXISTS "QuizAttempt_userId_questionId_key" ON "QuizAttempt"("userId", "questionId");
CREATE INDEX IF NOT EXISTS "QuizAttempt_userId_pointsEarned_idx" ON "QuizAttempt"("userId", "pointsEarned");

CREATE UNIQUE INDEX IF NOT EXISTS "DailyChallenge_title_key" ON "DailyChallenge"("title");
CREATE UNIQUE INDEX IF NOT EXISTS "ChallengeCompletion_userId_challengeId_key"
  ON "ChallengeCompletion"("userId", "challengeId");
CREATE INDEX IF NOT EXISTS "ChallengeCompletion_userId_idx" ON "ChallengeCompletion"("userId");

CREATE UNIQUE INDEX IF NOT EXISTS "FantasyTeam_userId_matchId_key" ON "FantasyTeam"("userId", "matchId");
CREATE INDEX IF NOT EXISTS "FantasyTeam_matchId_totalPoints_idx" ON "FantasyTeam"("matchId", "totalPoints");

CREATE INDEX IF NOT EXISTS "AdminAuditLog_createdAt_idx" ON "AdminAuditLog"("createdAt");
CREATE INDEX IF NOT EXISTS "AdminAuditLog_adminId_idx" ON "AdminAuditLog"("adminId");

-- Indexes added to existing models by the current Prisma schema.
CREATE INDEX IF NOT EXISTS "Match_status_idx" ON "Match"("status");
CREATE INDEX IF NOT EXISTS "Match_format_idx" ON "Match"("format");
CREATE INDEX IF NOT EXISTS "Match_category_idx" ON "Match"("category");
CREATE INDEX IF NOT EXISTS "Ball_matchId_innings_seq_idx" ON "Ball"("matchId", "innings", "seq");

-- Foreign keys for all newly modelled relations.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Player_teamId_fkey') THEN
    ALTER TABLE "Player" ADD CONSTRAINT "Player_teamId_fkey"
      FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'MatchPrediction_userId_fkey') THEN
    ALTER TABLE "MatchPrediction" ADD CONSTRAINT "MatchPrediction_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'MatchPrediction_matchId_fkey') THEN
    ALTER TABLE "MatchPrediction" ADD CONSTRAINT "MatchPrediction_matchId_fkey"
      FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ChatReaction_messageId_fkey') THEN
    ALTER TABLE "ChatReaction" ADD CONSTRAINT "ChatReaction_messageId_fkey"
      FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ChatReaction_userId_fkey') THEN
    ALTER TABLE "ChatReaction" ADD CONSTRAINT "ChatReaction_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'UserFavorite_userId_fkey') THEN
    ALTER TABLE "UserFavorite" ADD CONSTRAINT "UserFavorite_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'MatchBookmark_userId_fkey') THEN
    ALTER TABLE "MatchBookmark" ADD CONSTRAINT "MatchBookmark_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'MatchBookmark_matchId_fkey') THEN
    ALTER TABLE "MatchBookmark" ADD CONSTRAINT "MatchBookmark_matchId_fkey"
      FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'MatchReminder_userId_fkey') THEN
    ALTER TABLE "MatchReminder" ADD CONSTRAINT "MatchReminder_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'MatchReminder_matchId_fkey') THEN
    ALTER TABLE "MatchReminder" ADD CONSTRAINT "MatchReminder_matchId_fkey"
      FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Notification_userId_fkey') THEN
    ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'UserActivity_userId_fkey') THEN
    ALTER TABLE "UserActivity" ADD CONSTRAINT "UserActivity_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'QuizAttempt_userId_fkey') THEN
    ALTER TABLE "QuizAttempt" ADD CONSTRAINT "QuizAttempt_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'QuizAttempt_questionId_fkey') THEN
    ALTER TABLE "QuizAttempt" ADD CONSTRAINT "QuizAttempt_questionId_fkey"
      FOREIGN KEY ("questionId") REFERENCES "QuizQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ChallengeCompletion_userId_fkey') THEN
    ALTER TABLE "ChallengeCompletion" ADD CONSTRAINT "ChallengeCompletion_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ChallengeCompletion_challengeId_fkey') THEN
    ALTER TABLE "ChallengeCompletion" ADD CONSTRAINT "ChallengeCompletion_challengeId_fkey"
      FOREIGN KEY ("challengeId") REFERENCES "DailyChallenge"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FantasyTeam_userId_fkey') THEN
    ALTER TABLE "FantasyTeam" ADD CONSTRAINT "FantasyTeam_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FantasyTeam_matchId_fkey') THEN
    ALTER TABLE "FantasyTeam" ADD CONSTRAINT "FantasyTeam_matchId_fkey"
      FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AdminAuditLog_adminId_fkey') THEN
    ALTER TABLE "AdminAuditLog" ADD CONSTRAINT "AdminAuditLog_adminId_fkey"
      FOREIGN KEY ("adminId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

COMMIT;

