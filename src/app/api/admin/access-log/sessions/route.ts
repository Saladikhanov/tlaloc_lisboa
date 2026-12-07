import { NextResponse } from "next/server";
import { listSessions } from "@/lib/admin-access-store";
import { requireDeveloper } from "@/lib/admin-request";
import { readAccessFilters } from "@/lib/access-log-query";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const denied = await requireDeveloper();
  if (denied) return denied;

  const url = new URL(request.url);
  try {
    const data = await listSessions({ ...readAccessFilters(url), status: url.searchParams.get("status") ?? undefined });
    return NextResponse.json({ data }, { headers: noStore });
  } catch (error) {
    console.error("Access log sessions failed", error);
    return NextResponse.json({ error: "Could not load sessions." }, { status: 500, headers: noStore });
  }
}
