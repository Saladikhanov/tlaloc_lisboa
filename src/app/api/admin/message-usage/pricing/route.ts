import { NextResponse } from "next/server";
import { getAdminRequestRole } from "@/lib/admin-request";
import { MessagePricingError, pricingToView, savePricing } from "@/lib/message-usage-store";

const noStore = { "Cache-Control": "no-store" };

// Developer only: prices, base fee and billing day decide what the restaurant is billed.
// Checked on the server, so hiding the form in the page is only a convenience.
export async function PUT(request: Request) {
  const role = await getAdminRequestRole();
  if (!role) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (role !== "developer") {
    return NextResponse.json({ error: "Developer access required." }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  try {
    const pricing = await savePricing({
      baseFee: body.baseFee,
      nextBaseFee: body.nextBaseFee,
      nextBaseFeeFrom: body.nextBaseFeeFrom,
      setupPrice: body.setupPrice,
      setupMonthly: body.setupMonthly,
      setupFrom: body.setupFrom,
      emailFreeAllowance: body.emailFreeAllowance,
      emailStartCount: body.emailStartCount,
      emailStartPeriod: body.emailStartPeriod,
      documentIssuer: body.documentIssuer,
      documentFooter: body.documentFooter,
      billingDay: body.billingDay,
      chargeMessages: body.chargeMessages,
      billingStart: body.billingStart,
      baseFeeItems: body.baseFeeItems,
      email: body.email,
      telegram: body.telegram,
      whatsapp: body.whatsapp,
    });
    return NextResponse.json({ data: pricingToView(pricing) }, { headers: noStore });
  } catch (error) {
    if (error instanceof MessagePricingError) {
      return NextResponse.json({ error: error.message }, { status: 400, headers: noStore });
    }
    return NextResponse.json({ error: "Could not save pricing." }, { status: 500, headers: noStore });
  }
}
