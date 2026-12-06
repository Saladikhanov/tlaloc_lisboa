import { after, NextResponse } from "next/server";
import { confirmReservation, isConfirmKind } from "@/lib/reservation-confirm-flow";
import { verifyReservationConfirmToken } from "@/lib/reservation-confirmation";
import { notifyGuestConfirmed } from "@/lib/reservation-guest-confirmation";

const noStore = { "Cache-Control": "no-store" };

// Confirms a booking after staff press the button on the confirmation page.
// The signed token is the only credential (same as the old email link).
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ state: "invalid" }, { status: 400, headers: noStore });
  }

  const { kind, token } = (body ?? {}) as { kind?: unknown; token?: unknown };
  if (typeof kind !== "string" || !isConfirmKind(kind) || typeof token !== "string") {
    return NextResponse.json({ state: "invalid" }, { status: 400, headers: noStore });
  }

  const result = await confirmReservation(kind, token);

  // Tell the guest after the response is sent; it never delays or fails the confirmation.
  if (kind === "v2" && result.state === "confirmed") {
    const id = verifyReservationConfirmToken(token);
    if (id) {
      after(() => notifyGuestConfirmed(id));
    }
  }

  return NextResponse.json(result, {
    status: result.state === "error" ? 500 : 200,
    headers: noStore,
  });
}
