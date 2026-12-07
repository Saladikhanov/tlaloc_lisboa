import { getAdminRequestSession } from "@/lib/admin-request";
import { getSessionUsername } from "@/lib/admin-access-store";
import { reportProblemLater } from "@/lib/health-report";
import { allowReport, validateClientReport } from "@/lib/health-rules";

export const dynamic = "force-dynamic";

// Per server instance, so the limit is approximate; the grouping in reportProblem keeps the bot quiet anyway.
const hits = new Map<string, number[]>();

// Feature 018: the back-office page reports its own crashes and failed (5xx) admin calls here.
// Signed-in staff only. Always 204 so reporting can never become a visible error.
export async function POST(request: Request) {
  const session = await getAdminRequestSession();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const report = validateClientReport(await request.json().catch(() => null));
  const limitKey = session.sessionId ?? `role:${session.role}`;
  if (!report || !allowReport(hits, limitKey)) {
    return new Response(null, { status: 204 });
  }

  const username = session.sessionId ? await getSessionUsername(session.sessionId) : null;

  reportProblemLater({
    kind: report.kind,
    place: `${report.area}: ${report.place}`,
    message: report.message,
    errorName: report.kind === "admin_api_error" ? "ApiError" : "ScreenError",
    username,
  });
  return new Response(null, { status: 204 });
}
