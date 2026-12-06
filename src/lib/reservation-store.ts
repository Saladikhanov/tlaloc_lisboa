import type { Reservation } from "@prisma/client";
import { isValidEmail } from "@/lib/email-validation";
import { prisma } from "@/lib/prisma";
import { syncRewardCodesForReservation } from "@/lib/reward-store";
import type { ReservationPayload, ReservationRecord } from "@/lib/types";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;

const getPrisma = () => {
  if (!prisma) {
    throw new Error("DATABASE_URL is not configured.");
  }

  return prisma;
};

const normalizeString = (value: string, field: string): string => {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${field} is required.`);
  }
  return trimmed;
};

const normalizeOptionalString = (value?: string): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

const toReservationRecord = (reservation: Reservation): ReservationRecord => ({
  id: reservation.id,
  locale: reservation.locale,
  fullName: reservation.fullName,
  phone: reservation.phone,
  email: reservation.email ?? undefined,
  date: reservation.date,
  time: reservation.time,
  guests: reservation.guests,
  otherInfo: reservation.otherInfo ?? undefined,
  isRead: reservation.isRead,
  isTest: reservation.isTest,
  status: reservation.status,
  archivedAt: reservation.archivedAt?.toISOString(),
  createdAt: reservation.createdAt.toISOString(),
  updatedAt: reservation.updatedAt.toISOString(),
});

export const createReservation = async (
  payload: ReservationPayload,
): Promise<ReservationRecord> => {
  const date = normalizeString(payload.date, "date");
  const time = normalizeString(payload.time, "time");
  if (!datePattern.test(date)) {
    throw new Error("date must be YYYY-MM-DD.");
  }
  if (!timePattern.test(time)) {
    throw new Error("time must be HH:MM.");
  }

  const email = normalizeOptionalString(payload.email);
  if (email && !isValidEmail(email)) {
    throw new Error("email is not valid.");
  }

  const reservation = await getPrisma().reservation.create({
    data: {
      locale: payload.locale,
      fullName: normalizeString(payload.fullName, "fullName"),
      phone: normalizeString(payload.phone, "phone"),
      email: email ?? null,
      date,
      time,
      guests: normalizeString(payload.guests, "guests"),
      otherInfo: normalizeOptionalString(payload.otherInfo) ?? null,
      isTest: payload.fullName.trim().toLowerCase() === "test",
    },
  });

  return toReservationRecord(reservation);
};

// Once-only guard for the guest "confirmed" email: only the caller that flips the marker
// from null gets the record back and may send. Release it if the send did not happen.
export const claimGuestConfirmationEmail = async (
  id: string,
): Promise<ReservationRecord | null> => {
  const client = getPrisma();
  const claimed = await client.reservation.updateMany({
    where: {
      id,
      status: "confirmed",
      archivedAt: null,
      email: { not: null },
      guestConfirmationEmailSentAt: null,
    },
    data: { guestConfirmationEmailSentAt: new Date() },
  });
  if (claimed.count === 0) {
    return null;
  }
  const row = await client.reservation.findUnique({ where: { id } });
  return row ? toReservationRecord(row) : null;
};

export const releaseGuestConfirmationEmail = async (id: string): Promise<void> => {
  await getPrisma().reservation.updateMany({
    where: { id },
    data: { guestConfirmationEmailSentAt: null },
  });
};

export const listReservations = async (): Promise<ReservationRecord[]> => {
  const reservations = await getPrisma().reservation.findMany({
    where: { archivedAt: null },
    orderBy: { createdAt: "desc" },
  });

  return reservations.map(toReservationRecord);
};

export type NewReservationSummary = {
  id: string;
  guestName: string;
  date: string;
  time: string;
  createdAt: string;
};

export const listNewReservationSummaries = async (
  since: Date,
): Promise<NewReservationSummary[]> => {
  const rows = await getPrisma().reservation.findMany({
    where: { archivedAt: null, createdAt: { gt: since } },
    select: { id: true, fullName: true, date: true, time: true, createdAt: true },
    orderBy: { createdAt: "asc" },
    take: 50,
  });

  return rows.map((row) => ({
    id: row.id,
    guestName: row.fullName,
    date: row.date,
    time: row.time,
    createdAt: row.createdAt.toISOString(),
  }));
};

export const updateReservationStatus = async (
  id: string,
  status: ReservationRecord["status"],
): Promise<ReservationRecord> => {
  const reservation = await getPrisma().reservation.update({
    where: { id },
    data: { status, isRead: status === "new" ? false : undefined },
  });

  await syncRewardCodesForReservation(id);

  return toReservationRecord(reservation);
};

export const markReservationAsRead = async (id: string): Promise<ReservationRecord> => {
  const reservation = await getPrisma().reservation.update({
    where: { id },
    data: { isRead: true },
  });

  return toReservationRecord(reservation);
};

export const archiveReservation = async (id: string): Promise<void> => {
  await getPrisma().reservation.update({
    where: { id },
    data: { archivedAt: new Date() },
  });
};

export const getReservationById = async (id: string): Promise<ReservationRecord | null> => {
  const reservation = await getPrisma().reservation.findUnique({ where: { id } });
  return reservation ? toReservationRecord(reservation) : null;
};

// Confirms only a booking that is still "new" and not archived: one atomic statement, so a
// second press or a booking cancelled in the meantime is never overwritten. Returns rows changed.
export const confirmReservationIfNew = async (id: string): Promise<number> => {
  const { count } = await getPrisma().reservation.updateMany({
    where: { id, status: "new", archivedAt: null },
    data: { status: "confirmed" },
  });

  if (count > 0) {
    await syncRewardCodesForReservation(id);
  }

  return count;
};
