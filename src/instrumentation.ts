// Feature 018: Next.js calls this for unexpected server errors in pages and API routes. They are grouped and
// sent to the master admin's Telegram bot (see src/lib/health-report.ts). Nothing here can change the response.
type RequestInfo = { path: string; method: string };

// Admin API failures are reported once, by the back-office page (it sees every 5xx, including the ones a route
// catches itself). Reporting them here too would file one fault as two problems and send two alerts.
const SKIP_PREFIXES = ["/api/admin/"];

export async function onRequestError(error: unknown, request: RequestInfo) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { maskPath } = await import("@/lib/health-rules");
  const place = maskPath(request.path);
  if (SKIP_PREFIXES.some((prefix) => place.startsWith(prefix))) return;

  const { reportProblem } = await import("@/lib/health-report");
  const err = error as { name?: string; message?: string } | null;
  await reportProblem({
    kind: "server_error",
    place: `${request.method} ${place}`,
    message: err?.message ?? "Unknown error",
    errorName: err?.name ?? "Error",
  });
}
