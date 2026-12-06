-- Feature 009: optional setup balance (price, monthly part, start period). Additive only.
ALTER TABLE "MessagePricing" ADD COLUMN "setupPriceCents" INTEGER;
ALTER TABLE "MessagePricing" ADD COLUMN "setupMonthlyCents" INTEGER;
ALTER TABLE "MessagePricing" ADD COLUMN "setupFrom" TEXT;
