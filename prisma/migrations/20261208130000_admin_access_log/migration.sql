-- CreateTable
CREATE TABLE "AdminSession" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "ip" TEXT NOT NULL,
    "country" TEXT,
    "region" TEXT,
    "city" TEXT,
    "browser" TEXT NOT NULL,
    "os" TEXT NOT NULL,
    "device" TEXT NOT NULL,
    "userAgent" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "endReason" TEXT,

    CONSTRAINT "AdminSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAccessEvent" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "outcome" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "role" TEXT,
    "sessionId" TEXT,
    "ip" TEXT NOT NULL,
    "country" TEXT,
    "region" TEXT,
    "city" TEXT,
    "browser" TEXT NOT NULL,
    "os" TEXT NOT NULL,
    "device" TEXT NOT NULL,
    "newLocation" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "AdminAccessEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAreaVisit" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAreaVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthProblem" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "place" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAlertAt" TIMESTAMP(3),
    "lastUsername" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "HealthProblem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AdminSession_startedAt_idx" ON "AdminSession"("startedAt" DESC);

-- CreateIndex
CREATE INDEX "AdminSession_username_startedAt_idx" ON "AdminSession"("username", "startedAt" DESC);

-- CreateIndex
CREATE INDEX "AdminSession_role_startedAt_idx" ON "AdminSession"("role", "startedAt" DESC);

-- CreateIndex
CREATE INDEX "AdminAccessEvent_createdAt_idx" ON "AdminAccessEvent"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "AdminAccessEvent_username_createdAt_idx" ON "AdminAccessEvent"("username", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "AdminAccessEvent_outcome_createdAt_idx" ON "AdminAccessEvent"("outcome", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "AdminAccessEvent_ip_outcome_createdAt_idx" ON "AdminAccessEvent"("ip", "outcome", "createdAt");

-- CreateIndex
CREATE INDEX "AdminAreaVisit_createdAt_idx" ON "AdminAreaVisit"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "AdminAreaVisit_sessionId_createdAt_idx" ON "AdminAreaVisit"("sessionId", "createdAt");

-- CreateIndex
CREATE INDEX "AdminAreaVisit_area_createdAt_idx" ON "AdminAreaVisit"("area", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "HealthProblem_key_key" ON "HealthProblem"("key");

-- CreateIndex
CREATE INDEX "HealthProblem_status_lastSeenAt_idx" ON "HealthProblem"("status", "lastSeenAt" DESC);
