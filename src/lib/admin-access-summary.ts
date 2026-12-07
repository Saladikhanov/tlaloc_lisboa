import { ADMIN_AREAS } from "@/lib/admin-areas";

// Feature 018: pure rules for the access log (periods, session status, usage rollups, CSV). No database here.

const TIME_ZONE = "Europe/Lisbon";
const MINUTE = 60_000;
export const ACTIVE_WINDOW_MINUTES = 5;
export const SESSION_LIFETIME_HOURS = 8;

// ---------- CSV ----------

/** One CSV cell. Quotes and commas are escaped, and a leading = + - @ or tab is neutralised so it cannot run as a formula. */
const FORMULA_START = /^[=+\-@\t\r]/;
const NEEDS_QUOTES = /[",\n\r]/;

export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (FORMULA_START.test(text)) text = `'${text}`;
  return NEEDS_QUOTES.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const csvRow = (cells: unknown[]): string => cells.map(csvCell).join(",");

// ---------- Periods (Europe/Lisbon days) ----------

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
export const isIsoDay = (value: unknown): value is string => typeof value === "string" && ISO_DAY.test(value);

const lisbonParts = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour"), min: get("minute"), s: get("second") };
};

export function lisbonDay(date: Date): string {
  const p = lisbonParts(date);
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

/** The instant a Lisbon calendar day starts (00:00 Lisbon), correct across summer time changes. */
export function lisbonDayStart(isoDay: string): Date {
  const [y, m, d] = isoDay.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, 0, 0);
  const p = lisbonParts(new Date(guess));
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s);
  return new Date(guess - (asUtc - guess));
}

export function addDays(isoDay: string, days: number): string {
  const [y, m, d] = isoDay.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days, 12)).toISOString().slice(0, 10);
}

export type PeriodRange = { from: Date; to: Date; fromDay: string; toDay: string };

/** [from, to) range for today, 7d, 30d or custom days (both ends included). Falls back to 7 days on bad input. */
export function resolvePeriod(period: string | null | undefined, fromDay?: string | null, toDay?: string | null, now = new Date()): PeriodRange {
  const today = lisbonDay(now);
  let start = addDays(today, -6);
  let end = today;
  if (period === "today") start = today;
  else if (period === "30d") start = addDays(today, -29);
  else if (period === "custom" && isIsoDay(fromDay) && isIsoDay(toDay) && fromDay <= toDay) {
    start = fromDay;
    end = toDay;
  }
  return { from: lisbonDayStart(start), to: lisbonDayStart(addDays(end, 1)), fromDay: start, toDay: end };
}

// ---------- Sessions ----------

export type SessionStatus = "active" | "idle" | "ended" | "expired";

type SessionTimes = { startedAt: Date; lastActivityAt: Date; endedAt: Date | null };

export function sessionStatus(session: SessionTimes, now = new Date()): SessionStatus {
  if (session.endedAt) return "ended";
  const expiresAt = session.startedAt.getTime() + SESSION_LIFETIME_HOURS * 60 * MINUTE;
  if (now.getTime() >= expiresAt) return "expired";
  return now.getTime() - session.lastActivityAt.getTime() <= ACTIVE_WINDOW_MINUTES * MINUTE ? "active" : "idle";
}

/** Minutes the session lasted: to sign-out, or to the last activity for sessions that were left open. */
export function sessionDurationMinutes(session: SessionTimes): number {
  const end = session.endedAt ?? session.lastActivityAt;
  return Math.max(0, Math.round((end.getTime() - session.startedAt.getTime()) / MINUTE));
}

// ---------- Usage rollups ----------

export type UsageVisit = { area: string; username: string; createdAt: Date };
export type UsageSession = { username: string; startedAt: Date; lastActivityAt: Date; endedAt: Date | null };
export type UsageEvent = { outcome: string; createdAt: Date };

export type UsageSummary = {
  areas: { area: string; visits: number; people: number }[];
  signInsByDay: { date: string; success: number; failed: number }[];
  activePeople: number;
  avgSessionMinutes: number;
  sessionsPerPerson: { username: string; sessions: number; lastSeen: string }[];
};

export function summarizeUsage(
  input: { visits: UsageVisit[]; sessions: UsageSession[]; events: UsageEvent[]; fromDay: string; toDay: string },
  areas: readonly string[] = ADMIN_AREAS,
): UsageSummary {
  const byArea = new Map<string, { visits: number; people: Set<string> }>();
  for (const area of areas) byArea.set(area, { visits: 0, people: new Set() });
  for (const visit of input.visits) {
    const entry = byArea.get(visit.area);
    if (!entry) continue;
    entry.visits += 1;
    entry.people.add(visit.username);
  }
  const areaRows = [...byArea.entries()]
    .map(([area, entry]) => ({ area, visits: entry.visits, people: entry.people.size }))
    .sort((a, b) => b.visits - a.visits || a.area.localeCompare(b.area));

  const days = new Map<string, { success: number; failed: number }>();
  for (let day = input.fromDay; day <= input.toDay; day = addDays(day, 1)) days.set(day, { success: 0, failed: 0 });
  for (const event of input.events) {
    const bucket = days.get(lisbonDay(event.createdAt));
    if (!bucket) continue;
    if (event.outcome === "success") bucket.success += 1;
    else if (event.outcome === "failed") bucket.failed += 1;
  }

  const people = new Map<string, { sessions: number; lastSeen: Date }>();
  let totalMinutes = 0;
  for (const session of input.sessions) {
    const entry = people.get(session.username) ?? { sessions: 0, lastSeen: session.lastActivityAt };
    entry.sessions += 1;
    if (session.lastActivityAt > entry.lastSeen) entry.lastSeen = session.lastActivityAt;
    people.set(session.username, entry);
    totalMinutes += sessionDurationMinutes(session);
  }

  return {
    areas: areaRows,
    signInsByDay: [...days.entries()].map(([date, counts]) => ({ date, ...counts })),
    activePeople: people.size,
    avgSessionMinutes: input.sessions.length ? Math.round(totalMinutes / input.sessions.length) : 0,
    sessionsPerPerson: [...people.entries()]
      .map(([username, entry]) => ({ username, sessions: entry.sessions, lastSeen: entry.lastSeen.toISOString() }))
      .sort((a, b) => b.sessions - a.sessions || a.username.localeCompare(b.username)),
  };
}
