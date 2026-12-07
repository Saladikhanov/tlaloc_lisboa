import { NextResponse } from "next/server";
import { getUsageData } from "@/lib/admin-access-store";
import { requireDeveloper } from "@/lib/admin-request";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const denied = await requireDeveloper();
  if (denied) return denied;

  const q = new URL(request.url).searchParams;
  try {
    const data = await getUsageData({
      period: q.get("period"),
      from: q.get("from"),
      to: q.get("to"),
      includeMaster: q.get("includeMaster") === "1",
    });
    return NextResponse.json({ data }, { headers: noStore });
  } catch (error) {
    console.error("Access log overview failed", error);
    return NextResponse.json({ error: "Could not load usage." }, { status: 500, headers: noStore });
  }
}
