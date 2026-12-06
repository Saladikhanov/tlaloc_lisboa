-- Feature 009: one-off extra charges on a billing period. New table only, additive.
CREATE TABLE "MessageExtraCharge" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessageExtraCharge_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MessageExtraCharge_periodId_idx" ON "MessageExtraCharge"("periodId");
