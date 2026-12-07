// Abuse protection for the public booking form (feature 010).
// Counts are read from BookingAttempt rows, one per saved booking, so limits hold across serverless instances.
// Every database problem fails open: a guest is never refused because the guard itself broke.
import { prisma } from "@/lib/prisma";

export const MIN_FILL_MS = 3000;
const MAX_BOOKINGS_PER_IP_PER_HOUR = 6;
const MAX_BOOKINGS_PER_PHONE_PER_DAY = 4;
const MAX_GUEST_EMAILS_PER_ADDRESS_PER_DAY = 3;
const MAX_GUEST_EMAILS_PER_HOUR = 30;

const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;
const ago = (ms: number) => new Date(Date.now() - ms);

export const phoneKeyOf = (phone: string): string => phone.replace(/\D/g, "").slice(-12) || phone.trim().slice(0, 12);

/** True for a bot: the hidden field was filled, or the form was submitted faster than a person can. */
export function looksLikeBot(honeypot: unknown, openedAt: unknown, now = Date.now()): boolean {
  if (typeof honeypot === "string" && honeypot.trim() !== "") return true;
  // A missing timestamp (an old cached page) is allowed; a future or too-recent one is not.
  if (typeof openedAt === "number" && Number.isFinite(openedAt)) {
    const elapsed = now - openedAt;
    if (elapsed < MIN_FILL_MS) return true;
  }
  return false;
}

export async function isBookingRateLimited(ip: string, phone: string): Promise<boolean> {
  if (!prisma) return false;
  try {
    const [byIp, byPhone] = await Promise.all([
      prisma.bookingAttempt.count({ where: { ip, createdAt: { gte: ago(HOUR_MS) } } }),
      prisma.bookingAttempt.count({ where: { phoneKey: phoneKeyOf(phone), createdAt: { gte: ago(DAY_MS) } } }),
    ]);
    return byIp >= MAX_BOOKINGS_PER_IP_PER_HOUR || byPhone >= MAX_BOOKINGS_PER_PHONE_PER_DAY;
  } catch (error) {
    console.error("Booking limit check failed", error);
    return false;
  }
}

/** Whether the guest "request received" email may go to this address now. */
export async function mayEmailGuest(email: string): Promise<boolean> {
  if (!prisma) return true;
  try {
    const [forAddress, inTotal] = await Promise.all([
      prisma.bookingAttempt.count({
        where: { email: email.toLowerCase(), guestEmailSent: true, createdAt: { gte: ago(DAY_MS) } },
      }),
      prisma.bookingAttempt.count({ where: { guestEmailSent: true, createdAt: { gte: ago(HOUR_MS) } } }),
    ]);
    return forAddress < MAX_GUEST_EMAILS_PER_ADDRESS_PER_DAY && inTotal < MAX_GUEST_EMAILS_PER_HOUR;
  } catch (error) {
    console.error("Guest email limit check failed", error);
    return true;
  }
}

/** Remember a saved booking; also drops rows older than two days. */
export async function recordBooking(input: {
  ip: string;
  phone: string;
  email?: string | null;
  guestEmailSent: boolean;
}): Promise<void> {
  if (!prisma) return;
  try {
    await prisma.bookingAttempt.create({
      data: {
        ip: input.ip,
        phoneKey: phoneKeyOf(input.phone),
        email: input.email ? input.email.toLowerCase() : null,
        guestEmailSent: input.guestEmailSent,
      },
    });
    await prisma.bookingAttempt.deleteMany({ where: { createdAt: { lt: ago(2 * DAY_MS) } } });
  } catch (error) {
    console.error("Booking record failed", error);
  }
}
