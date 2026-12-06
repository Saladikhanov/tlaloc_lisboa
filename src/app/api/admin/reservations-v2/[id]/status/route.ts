import { after, NextResponse } from "next/server";
import { isAdminRequestAuthenticated } from "@/lib/admin-request";
import { notifyGuestConfirmed } from "@/lib/reservation-guest-confirmation";
import { updateReservationV2Status } from "@/lib/reservation-v2-store";

type Payload = {
  status?: unknown;
};

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminRequestAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const payload = (await request.json().catch(() => null)) as Payload | null;
  const status = payload?.status;

  if (status !== "new" && status !== "confirmed" && status !== "cancelled" && status !== "no_show") {
    return NextResponse.json({ error: "Invalid status." }, { status: 400 });
  }

  try {
    const reservation = await updateReservationV2Status(id, status);
    if (status === "confirmed") {
      after(() => notifyGuestConfirmed(id));
    }
    return NextResponse.json({ data: reservation });
  } catch {
    return NextResponse.json(
      { error: "Could not update reservation status." },
      { status: 400 },
    );
  }
}
