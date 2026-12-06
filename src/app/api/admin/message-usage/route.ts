import { NextResponse } from "next/server";
import { getAdminRequestRole } from "@/lib/admin-request";
import { getPeriodSummary, resetMessageUsage, UnknownPeriodError } from "@/lib/message-usage-store";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

// Any signed-in admin can read usage and prices. Only the developer role can change them.
export async function GET(request: Request) {
  const role = await getAdminRequestRole();
  if (!role) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const period = new URL(request.url).searchParams.get("period") ?? undefined;

  try {
    const data = await getPeriodSummary(period || undefined);
    return NextResponse.json({ data: { role, ...data } }, { headers: noStore });
  } catch (error) {
    if (error instanceof UnknownPeriodError) {
      return NextResponse.json({ error: "Unknown period" }, { status: 400, headers: noStore });
    }
    return NextResponse.json(
      { error: "Could not load usage. Check the database connection." },
      { status: 500, headers: noStore },
    );
  }
}

// Reset usage: developer only, and only with an explicit confirmation in the body. Without it
// nothing is deleted.
export async function DELETE(request: Request) {
  const role = await getAdminRequestRole();
  if (!role) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (role !== "developer") {
    return NextResponse.json({ error: "Developer access required." }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as { confirm?: unknown } | null;
  if (body?.confirm !== true) {
    return NextResponse.json({ error: "Confirmation required." }, { status: 400, headers: noStore });
  }

  try {
    const deleted = await resetMessageUsage();
    return NextResponse.json({ data: { deleted } }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "Could not reset usage." }, { status: 500, headers: noStore });
  }
}
