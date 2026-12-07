import { prisma } from "@/lib/prisma";
import type { RequestContext } from "@/lib/request-context";
import type { Prisma } from "@prisma/client";
import {
  ACTIVE_WINDOW_MINUTES,
  SESSION_LIFETIME_HOURS,
  isIsoDay,
  lisbonDayStart,
  addDays,
  resolvePeriod,
  sessionDurationMinutes,
  sessionStatus,
  summarizeUsage,
  type SessionStatus,
  type UsageSummary,
} from "@/lib/admin-access-summary";

// Feature 018: access log storage. Every write here is best-effort: it logs and returns, never throws,
// so a logging problem can never block a sign-in or a page. Reads (below) are for the master admin only.

export const RETENTION_DAYS = 365;
const DAY_MS = 24 * 60 * 60_000;
export const VISIT_DEDUPE_SECONDS = 60;
export const BLOCKED_PER_IP_PER_HOUR = 5;
const MAX_USERNAME = 100;

export const retentionStart = (now = new Date()): Date => new Date(now.getTime() - RETENTION_DAYS * DAY_MS);

const cut = (value: string) => value.slice(0, MAX_USERNAME);

export type AccessOutcome = "success" | "failed" | "signout" | "blocked";

const contextFields = (ctx: RequestContext) => ({
  ip: ctx.ip,
  country: ctx.geo.country,
  region: ctx.geo.region,
  city: ctx.geo.city,
  browser: ctx.browser,
  os: ctx.os,
  device: ctx.device,
});

/**
 * True when this account has signed in before, but never from this country. An account's first recorded sign-in
 * is not "new" (nothing to compare with: every existing account would raise one when this feature ships), and an
 * unknown country is never "new".
 */
export async function isNewCountry(username: string, country: string | null): Promise<boolean> {
  if (!prisma || !country) return false;
  try {
    const name = cut(username);
    const [fromHere, any] = await Promise.all([
      prisma.adminAccessEvent.findFirst({ where: { username: name, outcome: "success", country }, select: { id: true } }),
      prisma.adminAccessEvent.findFirst({ where: { username: name, outcome: "success" }, select: { id: true } }),
    ]);
    return !fromHere && Boolean(any);
  } catch (error) {
    console.error("Access log new-country check failed", error);
    return false;
  }
}

/** True when the typed username belongs to a developer (master) account. */
export async function isMasterUsername(username: string): Promise<boolean> {
  if (!prisma || !username) return false;
  try {
    const user = await prisma.adminUser.findUnique({ where: { username }, select: { role: true } });
    return user?.role === "developer";
  } catch {
    return false;
  }
}

export async function startSession(input: {
  username: string;
  role: string;
  ctx: RequestContext;
}): Promise<string | null> {
  if (!prisma) return null;
  try {
    const session = await prisma.adminSession.create({
      data: {
        username: cut(input.username),
        role: input.role,
        ...contextFields(input.ctx),
        userAgent: input.ctx.userAgent,
      },
      select: { id: true },
    });
    return session.id;
  } catch (error) {
    console.error("Access log session start failed", error);
    return null;
  }
}

export async function recordEvent(input: {
  outcome: AccessOutcome;
  username: string;
  role?: string | null;
  sessionId?: string | null;
  ctx: RequestContext;
  newLocation?: boolean;
}): Promise<void> {
  if (!prisma) return;
  try {
    await prisma.adminAccessEvent.create({
      data: {
        outcome: input.outcome,
        username: cut(input.username),
        role: input.role ?? null,
        sessionId: input.sessionId ?? null,
        ...contextFields(input.ctx),
        newLocation: input.newLocation ?? false,
      },
    });
  } catch (error) {
    console.error("Access log event write failed", error);
  }
}

/** Record a lock-out refusal, at most BLOCKED_PER_IP_PER_HOUR per address per hour so an attack cannot flood the log. */
export async function recordBlockedAttempt(username: string, ctx: RequestContext): Promise<void> {
  if (!prisma) return;
  try {
    const recent = await prisma.adminAccessEvent.count({
      where: { ip: ctx.ip, outcome: "blocked", createdAt: { gte: new Date(Date.now() - 60 * 60_000) } },
    });
    if (recent >= BLOCKED_PER_IP_PER_HOUR) return;
  } catch (error) {
    console.error("Access log blocked check failed", error);
    return;
  }
  await recordEvent({ outcome: "blocked", username, ctx });
}

export async function getSessionUsername(sessionId: string): Promise<string | null> {
  if (!prisma) return null;
  try {
    return (await prisma.adminSession.findUnique({ where: { id: sessionId }, select: { username: true } }))?.username ?? null;
  } catch {
    return null;
  }
}

export async function endSession(sessionId: string): Promise<{ username: string; role: string } | null> {
  if (!prisma) return null;
  try {
    const now = new Date();
    const session = await prisma.adminSession.update({
      where: { id: sessionId },
      data: { endedAt: now, lastActivityAt: now, endReason: "signed_out" },
      select: { username: true, role: true },
    });
    return session;
  } catch {
    // Unknown id (for example pruned) is fine.
    return null;
  }
}

export async function touchSession(sessionId: string): Promise<void> {
  if (!prisma) return;
  try {
    await prisma.adminSession.updateMany({
      where: { id: sessionId, endedAt: null },
      data: { lastActivityAt: new Date() },
    });
  } catch (error) {
    console.error("Access log heartbeat failed", error);
  }
}

/** One area visit. A repeat of the same area in the same session within a minute is ignored (reloads, quick tab flicks). */
export async function recordVisit(input: { sessionId: string; role: string; area: string }): Promise<void> {
  if (!prisma) return;
  try {
    // The username lives on the session row, which keeps the cookie small. An unknown session (pruned) records nothing.
    const session = await prisma.adminSession.findUnique({ where: { id: input.sessionId }, select: { username: true } });
    if (!session) return;
    const since = new Date(Date.now() - VISIT_DEDUPE_SECONDS * 1000);
    const repeat = await prisma.adminAreaVisit.findFirst({
      where: { sessionId: input.sessionId, area: input.area, createdAt: { gte: since } },
      select: { id: true },
    });
    if (!repeat) {
      await prisma.adminAreaVisit.create({
        data: { sessionId: input.sessionId, username: session.username, role: input.role, area: input.area },
      });
    }
    await touchSession(input.sessionId);
  } catch (error) {
    console.error("Access log visit write failed", error);
  }
}

/** Housekeeping: drop everything older than the retention period. Reads also apply the cutoff, so this is not load-bearing. */
export async function pruneOldRows(): Promise<void> {
  if (!prisma) return;
  try {
    const before = retentionStart();
    await Promise.all([
      prisma.adminAccessEvent.deleteMany({ where: { createdAt: { lt: before } } }),
      prisma.adminSession.deleteMany({ where: { startedAt: { lt: before } } }),
      prisma.adminAreaVisit.deleteMany({ where: { createdAt: { lt: before } } }),
      prisma.healthProblem.deleteMany({ where: { lastSeenAt: { lt: before } } }),
    ]);
  } catch (error) {
    console.error("Access log prune failed", error);
  }
}

// ---------- Reads (master admin only; the routes check the role) ----------

const clampLimit = (limit: number | undefined, fallback = 50) =>
  Math.min(Math.max(Math.floor(limit ?? fallback) || fallback, 1), 200);

/** createdAt range from optional Lisbon days, never older than the retention period. */
function dateRange(from?: string | null, to?: string | null): Prisma.DateTimeFilter {
  const floor = retentionStart();
  let gte = floor;
  if (isIsoDay(from)) {
    const start = lisbonDayStart(from);
    if (start > gte) gte = start;
  }
  const range: Prisma.DateTimeFilter = { gte };
  if (isIsoDay(to)) range.lt = lisbonDayStart(addDays(to, 1));
  return range;
}

/**
 * Excludes master (developer) sign-ins and sign-outs unless asked; a null role (unknown username) counts as regular.
 * Failed and blocked attempts are always shown, also against the master username: an attack on that account is
 * exactly what this log is for.
 */
const masterFilter = (includeMaster: boolean): Prisma.AdminAccessEventWhereInput =>
  includeMaster ? {} : { OR: [{ role: null }, { role: { not: "developer" } }, { outcome: { in: ["failed", "blocked"] } }] };

export type AccessFilters = {
  username?: string;
  outcome?: string;
  from?: string | null;
  to?: string | null;
  includeMaster?: boolean;
  cursor?: string | null;
  limit?: number;
};

const OUTCOMES = ["success", "failed", "signout", "blocked"];

function eventWhere(filters: AccessFilters): Prisma.AdminAccessEventWhereInput {
  return {
    AND: [
      { createdAt: dateRange(filters.from, filters.to) },
      masterFilter(filters.includeMaster ?? false),
      filters.username ? { username: { contains: filters.username.trim().slice(0, MAX_USERNAME), mode: "insensitive" } } : {},
      filters.outcome && OUTCOMES.includes(filters.outcome) ? { outcome: filters.outcome } : {},
    ],
  };
}

export async function listEvents(filters: AccessFilters) {
  if (!prisma) return { items: [], nextCursor: null as string | null };
  const limit = clampLimit(filters.limit);
  const rows = await prisma.adminAccessEvent.findMany({
    where: eventWhere(filters),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1].id : null };
}

/** All filtered rows for the CSV export, capped. */
export async function exportEvents(filters: AccessFilters, max = 10_000) {
  if (!prisma) return [];
  return prisma.adminAccessEvent.findMany({
    where: eventWhere(filters),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: max,
  });
}

// ---------- Sessions ----------

export type SessionFilters = AccessFilters & { status?: string };

function sessionWhere(filters: SessionFilters, now = new Date()): Prisma.AdminSessionWhereInput {
  const activeSince = new Date(now.getTime() - ACTIVE_WINDOW_MINUTES * 60_000);
  const expiryCutoff = new Date(now.getTime() - SESSION_LIFETIME_HOURS * 3_600_000);
  const status = filters.status as SessionStatus | undefined;
  const statusFilter: Prisma.AdminSessionWhereInput =
    status === "ended"
      ? { endedAt: { not: null } }
      : status === "expired"
        ? { endedAt: null, startedAt: { lte: expiryCutoff } }
        : status === "active"
          ? { endedAt: null, startedAt: { gt: expiryCutoff }, lastActivityAt: { gte: activeSince } }
          : status === "idle"
            ? { endedAt: null, startedAt: { gt: expiryCutoff }, lastActivityAt: { lt: activeSince } }
            : {};
  return {
    AND: [
      { startedAt: dateRange(filters.from, filters.to) },
      filters.includeMaster ? {} : { role: { not: "developer" } },
      filters.username ? { username: { contains: filters.username.trim().slice(0, MAX_USERNAME), mode: "insensitive" } } : {},
      statusFilter,
    ],
  };
}

export async function listSessions(filters: SessionFilters) {
  if (!prisma) return { items: [], nextCursor: null as string | null, activeNow: 0 };
  const limit = clampLimit(filters.limit);
  const now = new Date();
  const [rows, activeNow] = await Promise.all([
    prisma.adminSession.findMany({
      where: sessionWhere(filters, now),
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
    }),
    prisma.adminSession.count({ where: sessionWhere({ includeMaster: filters.includeMaster, status: "active" }, now) }),
  ]);
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const items = page.map((session) => ({
    ...session,
    status: sessionStatus(session, now),
    durationMinutes: sessionDurationMinutes(session),
  }));
  return { items, nextCursor: hasMore ? page[page.length - 1].id : null, activeNow };
}

export async function getSessionTrail(id: string) {
  if (!prisma) return null;
  const session = await prisma.adminSession.findUnique({ where: { id } });
  if (!session) return null;
  const visits = await prisma.adminAreaVisit.findMany({
    where: { sessionId: id },
    orderBy: { createdAt: "asc" },
    take: 500,
    select: { area: true, createdAt: true },
  });
  const now = new Date();
  return {
    session: { ...session, status: sessionStatus(session, now), durationMinutes: sessionDurationMinutes(session) },
    visits,
  };
}

export type TrailEntry = {
  at: Date;
  kind: "session" | "event" | "visit";
  label: string;
  detail: string;
  sessionId: string | null;
};

/** One account's sign-ins, sessions and area visits merged in time order (newest first), last 12 months. */
export async function getPersonTrail(username: string, limit = 200): Promise<TrailEntry[]> {
  if (!prisma) return [];
  const where = { username: cut(username), createdAt: { gte: retentionStart() } };
  const cap = clampLimit(limit, 200);
  const [events, sessions, visits] = await Promise.all([
    prisma.adminAccessEvent.findMany({ where, orderBy: { createdAt: "desc" }, take: cap }),
    prisma.adminSession.findMany({
      where: { username: cut(username), startedAt: { gte: retentionStart() } },
      orderBy: { startedAt: "desc" },
      take: cap,
    }),
    prisma.adminAreaVisit.findMany({ where, orderBy: { createdAt: "desc" }, take: cap }),
  ]);
  const place = (row: { city: string | null; country: string | null }) =>
    [row.city, row.country].filter(Boolean).join(", ") || "Unknown";
  const entries: TrailEntry[] = [
    ...events.map((row) => ({
      at: row.createdAt,
      kind: "event" as const,
      label: row.outcome,
      detail: `${row.ip} · ${place(row)} · ${row.browser} on ${row.os}${row.newLocation ? " · new location" : ""}`,
      sessionId: row.sessionId,
    })),
    ...sessions.map((row) => ({
      at: row.startedAt,
      kind: "session" as const,
      label: "session started",
      detail: `${row.ip} · ${place(row)} · ${row.browser} on ${row.os} (${row.device})`,
      sessionId: row.id,
    })),
    ...visits.map((row) => ({ at: row.createdAt, kind: "visit" as const, label: row.area, detail: "", sessionId: row.sessionId })),
  ];
  return entries.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, cap);
}

// ---------- Usage overview ----------

export async function getUsageData(input: {
  period?: string | null;
  from?: string | null;
  to?: string | null;
  includeMaster?: boolean;
}): Promise<
  UsageSummary & {
    period: { fromDay: string; toDay: string };
    activeNow: { username: string; lastActivityAt: string }[];
  }
> {
  const range = resolvePeriod(input.period, input.from, input.to);
  const floor = retentionStart();
  const gte = range.from > floor ? range.from : floor;
  const createdAt = { gte, lt: range.to };
  const roleFilter = input.includeMaster ? {} : { role: { not: "developer" } };

  if (!prisma) {
    return { ...summarizeUsage({ visits: [], sessions: [], events: [], fromDay: range.fromDay, toDay: range.toDay }), period: range, activeNow: [] };
  }

  const [visits, sessions, events, active] = await Promise.all([
    prisma.adminAreaVisit.findMany({ where: { createdAt, ...roleFilter }, select: { area: true, username: true, createdAt: true }, take: 50_000 }),
    prisma.adminSession.findMany({
      where: { startedAt: createdAt, ...roleFilter },
      select: { username: true, startedAt: true, lastActivityAt: true, endedAt: true },
      take: 20_000,
    }),
    prisma.adminAccessEvent.findMany({
      where: { createdAt, AND: [masterFilter(input.includeMaster ?? false)] },
      select: { outcome: true, createdAt: true },
      take: 50_000,
    }),
    prisma.adminSession.findMany({
      where: sessionWhere({ includeMaster: input.includeMaster, status: "active" }),
      select: { username: true, lastActivityAt: true },
      orderBy: { lastActivityAt: "desc" },
      take: 50,
    }),
  ]);

  return {
    ...summarizeUsage({ visits, sessions, events, fromDay: range.fromDay, toDay: range.toDay }),
    period: { fromDay: range.fromDay, toDay: range.toDay },
    activeNow: active.map((row) => ({ username: row.username, lastActivityAt: row.lastActivityAt.toISOString() })),
  };
}
