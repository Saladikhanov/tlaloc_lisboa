-- Marks that the guest "reservation confirmed" email was claimed/sent (once per reservation).
ALTER TABLE "ReservationV2" ADD COLUMN "guestConfirmationEmailSentAt" TIMESTAMP(3);
