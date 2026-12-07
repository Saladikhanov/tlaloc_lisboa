import { NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/admin-request";
import { resolveProblem } from "@/lib/health-report";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await requireDeveloper();
  if (denied) return denied;

  const { id } = await context.params;
  const ok = await resolveProblem(id);
  return ok ? new Response(null, { status: 204 }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
