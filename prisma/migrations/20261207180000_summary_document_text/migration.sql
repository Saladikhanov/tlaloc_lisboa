-- Feature 009: optional issuer name and footer note printed on the monthly summary. Additive only.
ALTER TABLE "MessagePricing" ADD COLUMN "documentIssuer" TEXT;
ALTER TABLE "MessagePricing" ADD COLUMN "documentFooter" TEXT;
