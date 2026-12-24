-- CreateTable
CREATE TABLE "TelegramPendingAction" (
    "id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "telegramUserId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),

    CONSTRAINT "TelegramPendingAction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TelegramPendingAction_expiresAt_idx" ON "TelegramPendingAction"("expiresAt");
