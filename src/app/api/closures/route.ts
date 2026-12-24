import { NextResponse } from "next/server";
import { lisbonToday, toPublicClosures } from "@/lib/closure-rules";
import { listClosuresFrom } from "@/lib/closure-store";

export const dynamic = "force-dynamic";

// Public on purpose: the booking calendar needs the closed days. See toPublicClosures for what is left out.
export async function GET() {
  try {
    const today = lisbonToday();
    return NextResponse.json({ data: toPublicClosures(await listClosuresFrom(today), today) });
  } catch {
    return NextResponse.json({ error: "Could not load closures." }, { status: 500 });
  }
}
