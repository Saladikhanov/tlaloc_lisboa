import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendMasterAlert } from "@/lib/master-alert";
import { ALERT_REPEAT_MINUTES, buildProblemText, MAX_MESSAGE, problemKey, redact, shouldAlert, type ProblemKind, type Severity } from "@/lib/health-rules";

// Feature 018: records a problem (grouped by kind, place and error) and tells the master admin on their own
// Telegram bot. Never throws and never makes the failure it reports worse.

export type ReportInput = {
  kind: ProblemKind;
  place: string;
  message: unknown;
  errorName?: string;
  severity?: Severity;
  username?: string | null;
};

// Used only when the database itself is down: it cannot hold the grouping then, so the 15-minute throttle is kept in memory.
const memoryAlerts = new Map<string, Date>();

export async function reportProblem(input: ReportInput): Promise<void> {
  try {
    const now = new Date();
    const severity: Severity = input.severity ?? (input.kind === "reservation_failed" ? "urgent" : "normal");
    const message = redact(input.message);
    const place = input.place.slice(0, 200);
    const key = problemKey(input.kind, place, (input.errorName ?? "Error").slice(0, 60));
    const username = input.username ? input.username.slice(0, 100) : null;

    let text: string | null = null;
    try {
      if (!prisma) throw new Error("no database");
      const existing = await prisma.healthProblem.findUnique({ where: { key } });
      const alert = shouldAlert(existing, now);

      const bump = (current: { severity: string }) =>
        prisma!.healthProblem.update({
          where: { key },
          data: {
            count: { increment: 1 },
            lastSeenAt: now,
            message: message.slice(0, MAX_MESSAGE),
            status: "open",
            resolvedAt: null,
            severity: severity === "urgent" ? "urgent" : current.severity,
            ...(username ? { lastUsername: username } : {}),
            ...(alert ? { lastAlertAt: now } : {}),
          },
        });

      let saved;
      if (existing) {
        saved = await bump(existing);
      } else {
        try {
          saved = await prisma.healthProblem.create({
            data: { key, kind: input.kind, severity, place, message, lastUsername: username, lastAlertAt: now },
          });
        } catch (error) {
          // Two first occurrences at the same moment: the other one created the row, so count this one on it.
          if ((error as { code?: string } | null)?.code !== "P2002") throw error;
          saved = await bump({ severity });
        }
      }

      if (alert) {
        text = buildProblemText({
          kind: input.kind,
          severity: saved.severity === "urgent" ? "urgent" : "normal",
          place,
          message,
          count: saved.count,
          firstSeenAt: saved.firstSeenAt,
          username: saved.lastUsername,
          repeat: Boolean(existing && existing.status === "open"),
        });
      }
    } catch {
      // The database is unavailable (often the very reason for the problem), so it could not be recorded.
      // Still tell the master admin, throttled in memory, and say so.
      const last = memoryAlerts.get(key);
      if (!last || now.getTime() - last.getTime() >= ALERT_REPEAT_MINUTES * 60_000) {
        memoryAlerts.set(key, now);
        if (memoryAlerts.size > 200) memoryAlerts.clear();
        text = `${buildProblemText({ kind: input.kind, severity, place, message, count: 1, firstSeenAt: now, username, repeat: false })}\nNot recorded in the Health view: the database was not reachable.`;
      }
    }

    if (text) await sendMasterAlert(text);
  } catch {
    // Reporting a problem must never cause one. The error is not logged with details (it may hold guest data).
    console.error("Health report failed");
  }
}

export async function listProblems(input: { status?: string; cursor?: string | null; limit?: number }) {
  if (!prisma) return { items: [], nextCursor: null as string | null, openCount: 0 };
  const limit = Math.min(Math.max(Math.floor(input.limit ?? 50) || 50, 1), 200);
  const status = input.status === "resolved" || input.status === "open" ? input.status : undefined;
  const [rows, openCount] = await Promise.all([
    prisma.healthProblem.findMany({
      where: status ? { status } : {},
      orderBy: [{ lastSeenAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
    }),
    prisma.healthProblem.count({ where: { status: "open" } }),
  ]);
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1].id : null, openCount };
}

export async function resolveProblem(id: string): Promise<boolean> {
  if (!prisma) return false;
  try {
    await prisma.healthProblem.update({ where: { id }, data: { status: "resolved", resolvedAt: new Date() } });
    return true;
  } catch {
    return false;
  }
}

/**
 * Report after the response is on its way, so a slow database or Telegram never delays a guest or staff member.
 * Outside a request (scripts, tests) `after` is not available, so it just runs.
 */
export function reportProblemLater(input: ReportInput): void {
  try {
    after(() => reportProblem(input));
  } catch {
    void reportProblem(input);
  }
}
