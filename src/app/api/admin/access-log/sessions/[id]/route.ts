import { NextResponse } from "next/server";
import { getSessionTrail } from "@/lib/admin-access-store";
import { requireDeveloper } from "@/lib/admin-request";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await requireDeveloper();
  if (denied) return denied;

  const { id } = await context.params;
  try {
    const data = await getSessionTrail(id);
    if (!data) return NextResponse.json({ error: "Not found" }, { status: 404, headers: noStore });
    return NextResponse.json({ data }, { headers: noStore });
  } catch (error) {
    console.error("Access log session trail failed", error);
    return NextResponse.json({ error: "Could not load the session." }, { status: 500, headers: noStore });
  }
}
