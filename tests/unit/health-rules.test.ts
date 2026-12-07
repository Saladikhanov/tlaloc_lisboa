import { describe, expect, it } from "vitest";
import { allowReport, buildProblemText, maskPath, problemKey, redact, shouldAlert, validateClientReport } from "@/lib/health-rules";

describe("redact", () => {
  it("masks emails, phone numbers and tokens", () => {
    expect(redact("failed for maria@example.com")).toBe("failed for [email]");
    expect(redact("call +351 912 345 678 now")).toBe("call [number] now");
    expect(redact("key abcdefghijklmnopqrstuvwxyz0123456789")).toBe("key [token]");
  });
  it("collapses whitespace, truncates and tolerates non-strings", () => {
    expect(redact("a\n\n  b")).toBe("a b");
    expect(redact("word ".repeat(100))).toHaveLength(200);
    expect(redact(undefined)).toBe("");
    expect(redact(new Error("boom"))).toBe("boom");
  });
});

describe("maskPath", () => {
  it("replaces ids and drops the query string", () => {
    expect(maskPath("/api/admin/reservations/ckabc1234567890abcdefgh/status?x=1")).toBe("/api/admin/reservations/:id/status");
    expect(maskPath("/api/x/123/y")).toBe("/api/x/:id/y");
    expect(maskPath("/api/x/3f2b8c1e-1111-2222-3333-444455556666")).toBe("/api/x/:id");
  });
  it("keeps plain routes and survives junk", () => {
    expect(maskPath("/api/reservations")).toBe("/api/reservations");
    expect(maskPath(undefined)).toBe("");
  });
});

describe("shouldAlert", () => {
  const now = new Date("2026-12-07T12:00:00Z");
  it("alerts for a new problem and a reopened one", () => {
    expect(shouldAlert(null, now)).toBe(true);
    expect(shouldAlert({ status: "resolved", lastAlertAt: now }, now)).toBe(true);
  });
  it("groups repeats inside 15 minutes and alerts again after", () => {
    expect(shouldAlert({ status: "open", lastAlertAt: new Date("2026-12-07T11:50:00Z") }, now)).toBe(false);
    expect(shouldAlert({ status: "open", lastAlertAt: new Date("2026-12-07T11:45:00Z") }, now)).toBe(true);
  });
  it("100 repeats in 10 minutes produce at most 2 alerts", () => {
    let last: Date | null = null;
    let alerts = 0;
    for (let i = 0; i < 100; i++) {
      const at = new Date(now.getTime() + i * 6_000);
      if (shouldAlert(i === 0 ? null : { status: "open", lastAlertAt: last }, at)) {
        alerts++;
        last = at;
      }
    }
    expect(alerts).toBeLessThanOrEqual(2);
  });
});

describe("problemKey", () => {
  it("is stable and distinguishes kind, place and error", () => {
    expect(problemKey("a", "/x", "E")).toBe(problemKey("a", "/x", "E"));
    expect(problemKey("a", "/x", "E")).not.toBe(problemKey("a", "/y", "E"));
  });
});

describe("validateClientReport", () => {
  it("accepts a screen error and an API 5xx", () => {
    expect(validateClientReport({ kind: "client_error", area: "menu", place: "/admin", message: "x is undefined" })).toMatchObject({ kind: "admin_client_error", area: "menu" });
    expect(validateClientReport({ kind: "api_error", area: "hours", place: "/api/admin/working-hours", status: 500, message: "bad" })).toMatchObject({ kind: "admin_api_error", message: "500 bad" });
  });
  it("rejects unknown areas and kinds, 4xx and non-objects", () => {
    expect(validateClientReport({ kind: "client_error", area: "hax", place: "/", message: "" })).toBeNull();
    expect(validateClientReport({ kind: "other", area: "menu" })).toBeNull();
    expect(validateClientReport({ kind: "api_error", area: "menu", status: 404 })).toBeNull();
    expect(validateClientReport({ kind: "api_error", area: "menu", status: "500x" })).toBeNull();
    expect(validateClientReport(null)).toBeNull();
  });
  it("caps and redacts what it accepts", () => {
    const report = validateClientReport({ kind: "client_error", area: "menu", place: "/api/a/123", message: "mail a@b.co " + "word ".repeat(100) });
    expect(report?.message.length).toBeLessThanOrEqual(200);
    expect(report?.message).not.toContain("a@b.co");
    expect(report?.place).toBe("/api/a/:id");
  });
});

describe("allowReport", () => {
  it("allows 10 a minute per key and then drops, then recovers", () => {
    const hits = new Map<string, number[]>();
    const t = 1_000_000;
    for (let i = 0; i < 10; i++) expect(allowReport(hits, "s1", t + i)).toBe(true);
    expect(allowReport(hits, "s1", t + 11)).toBe(false);
    expect(allowReport(hits, "s2", t + 11)).toBe(true);
    expect(allowReport(hits, "s1", t + 61_000)).toBe(true);
  });
});

describe("buildProblemText", () => {
  const base = { kind: "reservation_failed" as const, severity: "urgent" as const, place: "/api/reservations", message: "db down", count: 3, firstSeenAt: new Date("2026-12-07T10:00:00Z"), repeat: false };
  it("marks urgent problems and names the place", () => {
    const text = buildProblemText(base);
    expect(text.startsWith("URGENT: ")).toBe(true);
    expect(text).toContain("Where: /api/reservations");
    expect(text).not.toContain("Still happening");
  });
  it("adds the count on follow-ups and the reassurance for notifications", () => {
    expect(buildProblemText({ ...base, repeat: true })).toContain("Still happening: 3 times since 2026-12-07 10:00 UTC");
    expect(buildProblemText({ ...base, kind: "notification_failed", severity: "normal" })).toContain("The reservation itself is saved.");
  });
});
