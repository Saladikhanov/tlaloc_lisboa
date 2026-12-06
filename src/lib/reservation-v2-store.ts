import type { ReservationV2 } from "@prisma/client";
import { isValidEmail } from "@/lib/email-validation";
import { prisma } from "@/lib/prisma";
import { syncRewardCodesForReservation } from "@/lib/reward-store";
import type { ReservationV2Payload, ReservationV2Record } from "@/lib/types";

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

const toReservationV2Record = (reservation: ReservationV2): ReservationV2Record => ({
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

export const createReservationV2 = async (
  payload: ReservationV2Payload,
): Promise<ReservationV2Record> => {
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

  const reservation = await getPrisma().reservationV2.create({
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

  return toReservationV2Record(reservation);
};

// Once-only guard for the guest "confirmed" email: only the caller that flips the marker
// from null gets the record back and may send. Release it if the send did not happen.
export const claimGuestConfirmationEmail = async (
  id: string,
): Promise<ReservationV2Record | null> => {
  const client = getPrisma();
  const claimed = await client.reservationV2.updateMany({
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
  const row = await client.reservationV2.findUnique({ where: { id } });
  return row ? toReservationV2Record(row) : null;
};

export const releaseGuestConfirmationEmail = async (id: string): Promise<void> => {
  await getPrisma().reservationV2.updateMany({
    where: { id },
    data: { guestConfirmationEmailSentAt: null },
  });
};

export const listReservationsV2 = async (): Promise<ReservationV2Record[]> => {
  const reservations = await getPrisma().reservationV2.findMany({
    where: { archivedAt: null },
    orderBy: { createdAt: "desc" },
  });

  return reservations.map(toReservationV2Record);
};

export type NewReservationSummary = {
  id: string;
  version: "v1" | "v2";
  guestName: string;
  date: string;
  time: string;
  createdAt: string;
};

export const listNewReservationSummaries = async (
  since: Date,
): Promise<NewReservationSummary[]> => {
  const client = getPrisma();
  const [v2, v1] = await Promise.all([
    client.reservationV2.findMany({
      where: { archivedAt: null, createdAt: { gt: since } },
      select: { id: true, fullName: true, date: true, time: true, createdAt: true },
      orderBy: { createdAt: "asc" },
      take: 50,
    }),
    client.reservation.findMany({
      where: { createdAt: { gt: since } },
      select: { id: true, firstName: true, lastName: true, date: true, time: true, createdAt: true },
      orderBy: { createdAt: "asc" },
      take: 50,
    }),
  ]);

  return [
    ...v2.map((row) => ({
      id: row.id,
      version: "v2" as const,
      guestName: row.fullName,
      date: row.date,
      time: row.time,
      createdAt: row.createdAt.toISOString(),
    })),
    ...v1.map((row) => ({
      id: row.id,
      version: "v1" as const,
      guestName: `${row.firstName} ${row.lastName}`.trim(),
      date: row.date,
      time: row.time,
      createdAt: row.createdAt.toISOString(),
    })),
  ].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
};

export const updateReservationV2Status = async (
  id: string,
  status: ReservationV2Record["status"],
): Promise<ReservationV2Record> => {
  const reservation = await getPrisma().reservationV2.update({
    where: { id },
    data: { status, isRead: status === "new" ? false : undefined },
  });

  await syncRewardCodesForReservation("v2", id);

  return toReservationV2Record(reservation);
};

export const markReservationV2AsRead = async (id: string): Promise<ReservationV2Record> => {
  const reservation = await getPrisma().reservationV2.update({
    where: { id },
    data: { isRead: true },
  });

  return toReservationV2Record(reservation);
};

export const archiveReservationV2 = async (id: string): Promise<void> => {
  await getPrisma().reservationV2.update({
    where: { id },
    data: { archivedAt: new Date() },
  });
};

export const getReservationV2ById = async (id: string): Promise<ReservationV2Record | null> => {
  const reservation = await getPrisma().reservationV2.findUnique({ where: { id } });
  return reservation ? toReservationV2Record(reservation) : null;
};

// Confirms only a booking that is still "new" and not archived: one atomic statement, so a
// second press or a booking cancelled in the meantime is never overwritten. Returns rows changed.
export const confirmReservationV2IfNew = async (id: string): Promise<number> => {
  const { count } = await getPrisma().reservationV2.updateMany({
    where: { id, status: "new", archivedAt: null },
    data: { status: "confirmed" },
  });

  if (count > 0) {
    await syncRewardCodesForReservation("v2", id);
  }

  return count;
};
