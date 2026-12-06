-- Feature 009: editable list of what the base fee covers. Additive only.
ALTER TABLE "MessagePricing" ADD COLUMN "baseFeeItems" JSONB;
