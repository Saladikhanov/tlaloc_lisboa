-- Feature 009: paid tracking and the charge switch. Additive only.
ALTER TABLE "MessagePricing" ADD COLUMN "chargeMessages" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "MessagePricing" ADD COLUMN "billingStart" TEXT;

CREATE TABLE "MessageInvoice" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "MessageInvoice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MessageInvoice_periodId_key" ON "MessageInvoice"("periodId");
