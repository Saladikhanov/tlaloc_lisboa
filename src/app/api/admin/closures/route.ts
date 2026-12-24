import { NextResponse } from "next/server";
import { getClosureActor, respondWith, unauthorized } from "@/lib/closure-http";
import { addClosure } from "@/lib/closure-service";
import { listClosures } from "@/lib/closure-store";

export async function GET() {
  if (!(await getClosureActor())) return unauthorized();
  try {
    return NextResponse.json({ data: await listClosures() });
  } catch {
    return NextResponse.json({ error: "Could not load closures." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const actor = await getClosureActor();
  if (!actor) return unauthorized();
  return respondWith(addClosure(await request.json().catch(() => null), actor), 201);
}
