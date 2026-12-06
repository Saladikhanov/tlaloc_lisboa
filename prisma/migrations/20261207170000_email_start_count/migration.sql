-- Feature 009: starting email count (emails sent before tracking) and its period. Additive only.
ALTER TABLE "MessagePricing" ADD COLUMN "emailStartCount" INTEGER;
ALTER TABLE "MessagePricing" ADD COLUMN "emailStartPeriod" TEXT;
