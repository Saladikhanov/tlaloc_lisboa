import { NextResponse } from "next/server";
import { isAdminRequestAuthenticated } from "@/lib/admin-request";
import {
  createReservation,
  listReservations,
  markReservationAsRead,
  updateReservationStatus,
} from "@/lib/reservation-store";
import type { ReservationPayload } from "@/lib/types";

type Payload = Partial<ReservationPayload>;

const requiredFields: (keyof ReservationPayload)[] = [
  "locale",
  "fullName",
  "phone",
  "date",
  "time",
  "guests",
];

export async function GET() {
  if (!(await isAdminRequestAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    return NextResponse.json({ data: await listReservations() });
  } catch {
    return NextResponse.json(
      { error: "Database is not ready. Check PostgreSQL connection." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  if (!(await isAdminRequestAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const payload = (await request.json().catch(() => null)) as Payload | null;
  if (!payload) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  for (const field of requiredFields) {
    if (!payload[field]?.toString().trim()) {
      return NextResponse.json({ error: `${field} is required.` }, { status: 400 });
    }
  }

  if (payload.locale !== "en" && payload.locale !== "pt") {
    return NextResponse.json({ error: "locale must be 'en' or 'pt'." }, { status: 400 });
  }

  try {
    const createdReservation = await createReservation(payload as ReservationPayload);
    await updateReservationStatus(createdReservation.id, "confirmed");
    const data = await markReservationAsRead(createdReservation.id);
    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not create reservation." },
      { status: 400 },
    );
  }
}
