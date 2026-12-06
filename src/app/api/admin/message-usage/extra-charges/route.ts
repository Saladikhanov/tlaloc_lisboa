import { NextResponse } from "next/server";
import { getAdminRequestRole } from "@/lib/admin-request";
import {
  addExtraCharge,
  ExtraChargeError,
  getPeriodSummary,
  removeExtraCharge,
} from "@/lib/message-usage-store";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

type Body = { period?: unknown; label?: unknown; amount?: unknown; note?: unknown; id?: unknown };

// Developer only (checked on the server): add or remove a one-off extra charge on a period.
const handle = async (request: Request, action: (body: Body) => Promise<void>) => {
  const role = await getAdminRequestRole();
  if (!role) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (role !== "developer") {
    return NextResponse.json({ error: "Developer access required." }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as Body | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  try {
    await action(body);
    const data = await getPeriodSummary(typeof body.period === "string" ? body.period : undefined);
    return NextResponse.json({ data: { role, ...data } }, { headers: noStore });
  } catch (error) {
    if (error instanceof ExtraChargeError) {
      return NextResponse.json({ error: error.message }, { status: 400, headers: noStore });
    }
    return NextResponse.json({ error: "Could not save the extra charge." }, { status: 500, headers: noStore });
  }
};

export const POST = (request: Request) =>
  handle(request, (body) =>
    addExtraCharge({ period: body.period, label: body.label, amount: body.amount, note: body.note }),
  );

export const DELETE = (request: Request) =>
  handle(request, (body) => removeExtraCharge({ period: body.period, id: body.id }));
