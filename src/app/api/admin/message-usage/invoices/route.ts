import { NextResponse } from "next/server";
import { getAdminRequestRole } from "@/lib/admin-request";
import { getPeriodSummary, InvoiceError, setInvoicePaid } from "@/lib/message-usage-store";

const noStore = { "Cache-Control": "no-store" };

// Developer only: marks a finished billing period as paid or unpaid. Checked on the server.
export async function PUT(request: Request) {
  const role = await getAdminRequestRole();
  if (!role) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (role !== "developer") {
    return NextResponse.json({ error: "Developer access required." }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as {
    period?: unknown;
    paid?: unknown;
    note?: unknown;
  } | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  try {
    await setInvoicePaid({ period: body.period, paid: body.paid, note: body.note });
    const data = await getPeriodSummary(typeof body.period === "string" ? body.period : undefined);
    return NextResponse.json({ data: { role, ...data } }, { headers: noStore });
  } catch (error) {
    if (error instanceof InvoiceError) {
      return NextResponse.json({ error: error.message }, { status: 400, headers: noStore });
    }
    return NextResponse.json({ error: "Could not save the payment status." }, { status: 500, headers: noStore });
  }
}
