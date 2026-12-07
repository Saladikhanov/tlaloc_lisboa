import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAdminSessionToken, getAdminSessionInfo, getAdminSessionRole } from "@/lib/admin-auth";
import { createHmac } from "node:crypto";

const secret = "dev-admin-session-secret-change-me";
const sign = (payload: string) => createHmac("sha256", secret).update(payload).digest("hex");

describe("admin session token", () => {
  beforeEach(() => {
    vi.stubEnv("ADMIN_SESSION_SECRET", secret);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("round-trips role and session id for both roles", () => {
    for (const role of ["admin", "developer"] as const) {
      const token = createAdminSessionToken(role, "ckabc123");
      expect(getAdminSessionInfo(token)).toEqual({ role, sessionId: "ckabc123" });
      expect(getAdminSessionRole(token)).toBe(role);
    }
  });

  it("rejects a tampered session id, role or signature", () => {
    const [expiry, role, sid, signature] = createAdminSessionToken("admin", "ckabc123").split(".");
    expect(getAdminSessionInfo([expiry, role, "other", signature].join("."))).toBeNull();
    expect(getAdminSessionInfo([expiry, "developer", sid, signature].join("."))).toBeNull();
    expect(getAdminSessionInfo([expiry, role, sid, "0".repeat(signature.length)].join("."))).toBeNull();
  });

  it("rejects an expired token", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-07T10:00:00Z"));
    const token = createAdminSessionToken("admin", "ckabc123");
    vi.setSystemTime(new Date("2026-12-07T18:00:01Z"));
    expect(getAdminSessionInfo(token)).toBeNull();
  });

  it("keeps old tokens working with no session id", () => {
    const expiry = Math.floor(Date.now() / 1000) + 600;
    expect(getAdminSessionInfo(`${expiry}.${sign(`admin:${expiry}`)}`)).toEqual({ role: "admin", sessionId: null });
    expect(getAdminSessionInfo(`${expiry}.developer.${sign(`developer:${expiry}`)}`)).toEqual({
      role: "developer",
      sessionId: null,
    });
  });

  it("creates the old format when no session id is given", () => {
    expect(createAdminSessionToken("admin").split(".")).toHaveLength(2);
    expect(createAdminSessionToken("developer").split(".")).toHaveLength(3);
  });

  it("rejects missing and malformed tokens", () => {
    expect(getAdminSessionInfo(undefined)).toBeNull();
    expect(getAdminSessionInfo("")).toBeNull();
    expect(getAdminSessionInfo("a.b.c.d.e")).toBeNull();
    expect(getAdminSessionInfo("123.superuser.sid.sig")).toBeNull();
  });
});
