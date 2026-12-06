-- Feature 009: one scheduled base fee change (new fee from a later period start). Additive only.
ALTER TABLE "MessagePricing" ADD COLUMN "nextBaseFeeCents" INTEGER;
ALTER TABLE "MessagePricing" ADD COLUMN "nextBaseFeeFrom" TEXT;
