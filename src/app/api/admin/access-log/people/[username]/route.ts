import { NextResponse } from "next/server";
import { getPersonTrail } from "@/lib/admin-access-store";
import { requireDeveloper } from "@/lib/admin-request";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function GET(_request: Request, context: { params: Promise<{ username: string }> }) {
  const denied = await requireDeveloper();
  if (denied) return denied;

  const { username } = await context.params;
  try {
    const data = await getPersonTrail(decodeURIComponent(username));
    return NextResponse.json({ data: { username: decodeURIComponent(username), entries: data } }, { headers: noStore });
  } catch (error) {
    console.error("Access log person trail failed", error);
    return NextResponse.json({ error: "Could not load the trail." }, { status: 500, headers: noStore });
  }
}
