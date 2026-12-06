-- Feature 009: free email allowance per billing period. Additive only.
ALTER TABLE "MessagePricing" ADD COLUMN "emailFreeAllowance" INTEGER NOT NULL DEFAULT 3000;
