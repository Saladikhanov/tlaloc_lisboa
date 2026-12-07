import { after } from "next/server";
import { recordVisit, touchSession } from "@/lib/admin-access-store";
import { isAdminArea } from "@/lib/admin-areas";
import { getAdminRequestSession } from "@/lib/admin-request";

export const dynamic = "force-dynamic";

// Feature 018: the back office tells us which area a person opened ("visit") and that they are still
// working ("ping"). Always answers 204: a logging problem must never show up as an error for staff.
export async function POST(request: Request) {
  const session = await getAdminRequestSession();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { kind?: unknown; area?: unknown } | null;
  const sessionId = session.sessionId;
  if (!sessionId) {
    // Signed in before session tracking existed: nothing to attach this to.
    return new Response(null, { status: 204 });
  }

  if (body?.kind === "visit") {
    if (!isAdminArea(body.area)) {
      return Response.json({ error: "Unknown area" }, { status: 400 });
    }
    const area = body.area;
    after(() => recordVisit({ sessionId, role: session.role, area }));
  } else if (body?.kind === "ping") {
    after(() => touchSession(sessionId));
  } else {
    return Response.json({ error: "Unknown kind" }, { status: 400 });
  }

  return new Response(null, { status: 204 });
}
