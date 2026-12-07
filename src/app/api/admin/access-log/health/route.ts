import { NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/admin-request";
import { listProblems } from "@/lib/health-report";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const denied = await requireDeveloper();
  if (denied) return denied;

  const q = new URL(request.url).searchParams;
  try {
    const data = await listProblems({ status: q.get("status") ?? "open", cursor: q.get("cursor"), limit: Number(q.get("limit")) || undefined });
    return NextResponse.json({ data }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "Could not load problems." }, { status: 500, headers: noStore });
  }
}
