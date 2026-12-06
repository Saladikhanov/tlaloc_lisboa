-- Feature 009: message usage and pricing. Additive only.
ALTER TABLE "AdminUser" ADD COLUMN "role" TEXT NOT NULL DEFAULT 'admin';

CREATE TABLE "MessageUsage" (
    "id" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "recipients" INTEGER NOT NULL,
    "unitPriceE4" INTEGER NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessageUsage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MessageUsage_sentAt_idx" ON "MessageUsage"("sentAt");

CREATE TABLE "MessagePricing" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "baseFeeCents" INTEGER NOT NULL DEFAULT 10000,
    "billingDay" INTEGER NOT NULL DEFAULT 22,
    "emailPriceE4" INTEGER NOT NULL DEFAULT 0,
    "telegramPriceE4" INTEGER NOT NULL DEFAULT 0,
    "whatsappPriceE4" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MessagePricing_pkey" PRIMARY KEY ("id")
);
