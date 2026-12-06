-- Copy the old first-system bookings ("Reservation") into the single reservations table
-- ("ReservationV2") with the same ids, so history and reward codes keep resolving.
-- Idempotent: rows that already exist are skipped. Nothing is updated, deleted or dropped.
INSERT INTO "ReservationV2" (
    "id", "locale", "fullName", "phone", "email", "date", "time", "guests", "otherInfo",
    "isRead", "isTest", "status", "archivedAt", "guestConfirmationEmailSentAt",
    "createdAt", "updatedAt"
)
SELECT
    r."id",
    r."locale",
    btrim(concat_ws(' ', btrim(r."firstName"), btrim(r."lastName"))),
    r."phone",
    r."email",
    r."date",
    r."time",
    r."guests",
    NULLIF(concat_ws(' / ', NULLIF(btrim(r."occasion"), ''), NULLIF(btrim(r."notes"), '')), ''),
    r."isRead",
    false,
    r."status",
    NULL,
    NULL,
    r."createdAt",
    r."createdAt"
FROM "Reservation" r
ON CONFLICT ("id") DO NOTHING;
