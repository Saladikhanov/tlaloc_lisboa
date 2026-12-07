-- Feature 010 (booking abuse protection): one row per saved booking, used for rate limits. Additive only.
CREATE TABLE "BookingAttempt" (
    "id" TEXT NOT NULL,
    "ip" TEXT NOT NULL,
    "phoneKey" TEXT NOT NULL,
    "email" TEXT,
    "guestEmailSent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BookingAttempt_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "BookingAttempt_ip_createdAt_idx" ON "BookingAttempt"("ip", "createdAt");
CREATE INDEX "BookingAttempt_phoneKey_createdAt_idx" ON "BookingAttempt"("phoneKey", "createdAt");
CREATE INDEX "BookingAttempt_email_createdAt_idx" ON "BookingAttempt"("email", "createdAt");
CREATE INDEX "BookingAttempt_createdAt_idx" ON "BookingAttempt"("createdAt");
