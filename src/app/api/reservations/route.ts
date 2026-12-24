import { reportProblemLater } from "@/lib/health-report";
import { NextResponse } from "next/server";
import { createReservation } from "@/lib/reservation-store";
import {
  sendReservationEmails,
  sendReservationWhatsApp,
  sendReservationTelegram,
} from "@/lib/notifications";
import type { ReservationPayload } from "@/lib/types";
import { isValidEmail } from "@/lib/email-validation";
import { isValidPhone } from "@/lib/phone-validation";
import { getClientIp } from "@/lib/client-ip";
import { isBookingRateLimited, looksLikeBot, mayEmailGuest, recordBooking } from "@/lib/booking-guard";
import { emailDomainCanReceiveMail, isDisposableEmail } from "@/lib/email-domain-check";
import { listAvailableReservationSlots } from "@/lib/reservation-availability";
import { closureOn, lisbonToday } from "@/lib/closure-rules";
import { listClosuresFrom } from "@/lib/closure-store";
import en from "../../../../messages/en.json";
import pt from "../../../../messages/pt.json";

const requiredFields: (keyof ReservationPayload)[] = [
  "locale",
  "fullName",
  "phone",
  "date",
  "time",
  "guests",
];

export async function POST(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as Partial<ReservationPayload> & {
    website?: unknown;
    openedAt?: unknown;
  };

  // Bots get a normal-looking reply so they do not learn what tripped them; nothing is saved or sent.
  if (looksLikeBot(payload.website, payload.openedAt)) {
    return NextResponse.json({ message: "Reservation created" }, { status: 201 });
  }

  for (const field of requiredFields) {
    if (!payload[field]?.toString().trim()) {
      return NextResponse.json({ error: `${field} is required` }, { status: 400 });
    }
  }

  if (payload.locale !== "en" && payload.locale !== "pt") {
    return NextResponse.json({ error: "locale must be 'en' or 'pt'" }, { status: 400 });
  }

  if (!isValidPhone(payload.phone as string)) {
    const errorMessage =
      payload.locale === "pt"
        ? "Indique um número de telefone válido, só com números."
        : "Enter a valid phone number, digits only.";
    return NextResponse.json({ error: errorMessage, code: "invalid_phone" }, { status: 400 });
  }

  if (typeof payload.email === "string" && payload.email.trim() && !isValidEmail(payload.email)) {
    const errorMessage =
      payload.locale === "pt"
        ? "Indique um email válido ou deixe o campo vazio."
        : "Enter a valid email or leave the field empty.";
    return NextResponse.json({ error: errorMessage, code: "invalid_email" }, { status: 400 });
  }

  const email = typeof payload.email === "string" ? payload.email.trim() : "";
  if (email && !(await emailDomainCanReceiveMail(email))) {
    const errorMessage =
      payload.locale === "pt"
        ? "Verifique o seu email ou deixe o campo vazio."
        : "Check your email address, or leave the field empty.";
    return NextResponse.json({ error: errorMessage, code: "email_domain" }, { status: 400 });
  }

  const ip = getClientIp(request);
  if (await isBookingRateLimited(ip, payload.phone as string)) {
    const errorMessage =
      payload.locale === "pt"
        ? "Recebemos muitos pedidos deste dispositivo. Tente mais tarde ou ligue-nos para +351 21 809 3388."
        : "We have received many requests from this device. Please try again later or call us on +351 21 809 3388.";
    return NextResponse.json(
      { error: errorMessage, code: "rate_limited" },
      { status: 429, headers: { "Retry-After": "3600" } },
    );
  }

  if (closureOn(await listClosuresFrom(lisbonToday()), payload.date as string)) {
    const messages = payload.locale === "pt" ? pt : en;
    return NextResponse.json({ error: messages.Closures.bookingRefused, code: "closed" }, { status: 400 });
  }

  const availableSlots = await listAvailableReservationSlots(payload.date as string);
  if (!availableSlots.includes(payload.time as string)) {
    const errorMessage =
      payload.locale === "pt"
        ? "Desculpe, estamos lotados ou indisponiveis nesse horario. Escolha outro horario."
        : "Sorry, we are full or unavailable for that time. Please choose another slot.";
    return NextResponse.json({ error: errorMessage, code: "slot_unavailable" }, { status: 400 });
  }

  let saved = false;
  try {
    const reservation = await createReservation(payload as ReservationPayload);
    saved = true;

    // The booking is always saved and staff are always alerted; only the guest copy is rationed.
    const guestEmail = reservation.email?.trim() ?? "";
    const emailGuest = guestEmail !== "" && !isDisposableEmail(guestEmail) && (await mayEmailGuest(guestEmail));
    await recordBooking({
      ip,
      phone: reservation.phone,
      email: guestEmail || null,
      guestEmailSent: emailGuest,
    });

    const [emailStatus, whatsappStatus, telegramStatus] = await Promise.all([
      sendReservationEmails(reservation, { skipGuest: !emailGuest }),
      sendReservationWhatsApp(reservation),
      sendReservationTelegram(reservation),
    ]);

    return NextResponse.json(
      {
        data: reservation,
        message: "Reservation created",
        notifications: [emailStatus, whatsappStatus, telegramStatus],
      },
      { status: 201 },
    );
  } catch (error) {
    // The master admin is told right away. Only a failure to save the reservation is urgent; anything after the
    // reservation was stored (booking record, emails) is a normal problem, because the booking itself is safe.
    reportProblemLater(
      saved
        ? {
            kind: "server_error",
            place: "/api/reservations (after the reservation was saved)",
            message: error instanceof Error ? error.message : "Unknown error",
            errorName: error instanceof Error ? error.name : "Error",
            severity: "normal",
          }
        : {
            kind: "reservation_failed",
            place: "/api/reservations",
            message: error instanceof Error ? error.message : "Could not store reservation.",
            errorName: error instanceof Error ? error.name : "Error",
            severity: "urgent",
          },
    );
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not store reservation." },
      { status: 500 },
    );
  }
}
