import { describe, expect, it } from "vitest";
import {
  addDays,
  csvCell,
  csvRow,
  lisbonDay,
  lisbonDayStart,
  resolvePeriod,
  sessionDurationMinutes,
  sessionStatus,
  summarizeUsage,
} from "@/lib/admin-access-summary";

const at = (iso: string) => new Date(iso);

describe("csvCell", () => {
  it("neutralises formula starts", () => {
    for (const bad of ["=cmd|' /C calc'!A0", "+1", "-1", "@SUM(A1)", "\tx"]) {
      expect(csvCell(bad).replace(/^"/, "").startsWith("'")).toBe(true);
    }
  });
  it("escapes quotes, commas and newlines", () => {
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
    expect(csvCell("a\nb")).toBe('"a\nb"');
  });
  it("leaves plain text and handles null", () => {
    expect(csvCell("maria")).toBe("maria");
    expect(csvCell(null)).toBe("");
    expect(csvRow(["a", 2, null])).toBe("a,2,");
  });
});

describe("Lisbon days", () => {
  it("starts a winter day at 00:00 UTC and a summer day an hour earlier", () => {
    expect(lisbonDayStart("2026-12-07").toISOString()).toBe("2026-12-07T00:00:00.000Z");
    expect(lisbonDayStart("2026-07-01").toISOString()).toBe("2026-06-30T23:00:00.000Z");
  });
  it("puts late evening UTC on the next Lisbon day in summer", () => {
    expect(lisbonDay(at("2026-07-01T23:30:00Z"))).toBe("2026-07-02");
    expect(lisbonDay(at("2026-12-01T23:30:00Z"))).toBe("2026-12-01");
  });
  it("adds days across a month end", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("resolvePeriod", () => {
  const now = at("2026-12-07T10:00:00Z");
  it("today covers one Lisbon day", () => {
    const p = resolvePeriod("today", null, null, now);
    expect(p.fromDay).toBe("2026-12-07");
    expect(p.to.toISOString()).toBe("2026-12-08T00:00:00.000Z");
  });
  it("7d and 30d include today", () => {
    expect(resolvePeriod("7d", null, null, now).fromDay).toBe("2026-12-01");
    expect(resolvePeriod("30d", null, null, now).fromDay).toBe("2026-11-08");
  });
  it("custom uses both ends, bad input falls back to 7 days", () => {
    const p = resolvePeriod("custom", "2026-11-01", "2026-11-03", now);
    expect([p.fromDay, p.toDay]).toEqual(["2026-11-01", "2026-11-03"]);
    expect(resolvePeriod("custom", "nope", "2026-11-03", now).fromDay).toBe("2026-12-01");
    expect(resolvePeriod("custom", "2026-11-05", "2026-11-03", now).fromDay).toBe("2026-12-01");
  });
});

describe("sessionStatus and duration", () => {
  const start = at("2026-12-07T08:00:00Z");
  const base = { startedAt: start, lastActivityAt: start, endedAt: null as Date | null };

  it("is active at exactly 5 minutes and idle just after", () => {
    expect(sessionStatus({ ...base, lastActivityAt: at("2026-12-07T08:55:00Z") }, at("2026-12-07T09:00:00Z"))).toBe("active");
    expect(sessionStatus({ ...base, lastActivityAt: at("2026-12-07T08:54:59Z") }, at("2026-12-07T09:00:00Z"))).toBe("idle");
  });
  it("expires at 8 hours unless signed out", () => {
    expect(sessionStatus(base, at("2026-12-07T15:59:59Z"))).toBe("idle");
    expect(sessionStatus(base, at("2026-12-07T16:00:00Z"))).toBe("expired");
    expect(sessionStatus({ ...base, endedAt: at("2026-12-07T09:00:00Z") }, at("2026-12-08T09:00:00Z"))).toBe("ended");
  });
  it("measures duration to sign-out or last activity", () => {
    expect(sessionDurationMinutes({ ...base, endedAt: at("2026-12-07T08:30:00Z") })).toBe(30);
    expect(sessionDurationMinutes({ ...base, lastActivityAt: at("2026-12-07T08:12:00Z") })).toBe(12);
  });
});

describe("summarizeUsage", () => {
  const visits = [
    { area: "reservations", username: "a", createdAt: at("2026-12-07T09:00:00Z") },
    { area: "reservations", username: "a", createdAt: at("2026-12-07T09:05:00Z") },
    { area: "reservations", username: "b", createdAt: at("2026-12-07T09:10:00Z") },
    { area: "menu", username: "a", createdAt: at("2026-12-07T09:20:00Z") },
    { area: "gone", username: "a", createdAt: at("2026-12-07T09:20:00Z") },
  ];
  const sessions = [
    { username: "a", startedAt: at("2026-12-07T09:00:00Z"), lastActivityAt: at("2026-12-07T09:30:00Z"), endedAt: null },
    { username: "b", startedAt: at("2026-12-07T09:00:00Z"), lastActivityAt: at("2026-12-07T09:10:00Z"), endedAt: at("2026-12-07T09:10:00Z") },
  ];
  const events = [
    { outcome: "success", createdAt: at("2026-12-07T09:00:00Z") },
    { outcome: "failed", createdAt: at("2026-12-06T09:00:00Z") },
    { outcome: "signout", createdAt: at("2026-12-07T09:30:00Z") },
  ];
  const summary = summarizeUsage({ visits, sessions, events, fromDay: "2026-12-06", toDay: "2026-12-07" }, ["reservations", "menu", "hours"]);

  it("counts visits and distinct people, most used first, zero areas included, unknown areas ignored", () => {
    expect(summary.areas).toEqual([
      { area: "reservations", visits: 3, people: 2 },
      { area: "menu", visits: 1, people: 1 },
      { area: "hours", visits: 0, people: 0 },
    ]);
  });
  it("buckets sign-ins by Lisbon day, filling empty days", () => {
    expect(summary.signInsByDay).toEqual([
      { date: "2026-12-06", success: 0, failed: 1 },
      { date: "2026-12-07", success: 1, failed: 0 },
    ]);
  });
  it("averages session length and lists people", () => {
    expect(summary.avgSessionMinutes).toBe(20);
    expect(summary.activePeople).toBe(2);
    expect(summary.sessionsPerPerson[0].username).toBe("a");
  });
  it("copes with no data", () => {
    const empty = summarizeUsage({ visits: [], sessions: [], events: [], fromDay: "2026-12-07", toDay: "2026-12-07" }, ["menu"]);
    expect(empty.avgSessionMinutes).toBe(0);
    expect(empty.areas).toEqual([{ area: "menu", visits: 0, people: 0 }]);
  });
});
