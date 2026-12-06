import { NextResponse } from "next/server";
import { createReservation } from "@/lib/reservation-store";
import {
  sendReservationEmails,
  sendReservationWhatsApp,
  sendReservationTelegram,
} from "@/lib/notifications";
import type { ReservationPayload } from "@/lib/types";
import { isValidEmail } from "@/lib/email-validation";
import { listAvailableReservationSlots } from "@/lib/reservation-availability";

const requiredFields: (keyof ReservationPayload)[] = [
  "locale",
  "fullName",
  "phone",
  "date",
  "time",
  "guests",
];

export async function POST(request: Request) {
  const payload = (await request.json()) as Partial<ReservationPayload>;

  for (const field of requiredFields) {
    if (!payload[field]?.toString().trim()) {
      return NextResponse.json({ error: `${field} is required` }, { status: 400 });
    }
  }

  if (payload.locale !== "en" && payload.locale !== "pt") {
    return NextResponse.json({ error: "locale must be 'en' or 'pt'" }, { status: 400 });
  }

  if (typeof payload.email === "string" && payload.email.trim() && !isValidEmail(payload.email)) {
    const errorMessage =
      payload.locale === "pt"
        ? "Indique um email válido ou deixe o campo vazio."
        : "Enter a valid email or leave the field empty.";
    return NextResponse.json({ error: errorMessage, code: "invalid_email" }, { status: 400 });
  }

  const availableSlots = await listAvailableReservationSlots(payload.date as string);
  if (!availableSlots.includes(payload.time as string)) {
    const errorMessage =
      payload.locale === "pt"
        ? "Desculpe, estamos lotados ou indisponiveis nesse horario. Escolha outro horario."
        : "Sorry, we are full or unavailable for that time. Please choose another slot.";
    return NextResponse.json({ error: errorMessage, code: "slot_unavailable" }, { status: 400 });
  }

  try {
    const reservation = await createReservation(payload as ReservationPayload);
    const [emailStatus, whatsappStatus, telegramStatus] = await Promise.all([
      sendReservationEmails(reservation),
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
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not store reservation." },
      { status: 500 },
    );
  }
}
