import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildAccessAlertText, sendMasterAlert } from "@/lib/master-alert";

describe("sendMasterAlert", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("is skipped when the bot is not configured", async () => {
    vi.stubEnv("MASTER_TELEGRAM_BOT_TOKEN", "");
    vi.stubEnv("MASTER_TELEGRAM_CHAT_ID", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendMasterAlert("hi")).toBe("skipped");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("is skipped when only one value is set", async () => {
    vi.stubEnv("MASTER_TELEGRAM_BOT_TOKEN", "123:abc");
    vi.stubEnv("MASTER_TELEGRAM_CHAT_ID", "");
    vi.stubGlobal("fetch", vi.fn());
    expect(await sendMasterAlert("hi")).toBe("skipped");
  });

  it("sends once as plain text when configured", async () => {
    vi.stubEnv("MASTER_TELEGRAM_BOT_TOKEN", "123:abc");
    vi.stubEnv("MASTER_TELEGRAM_CHAT_ID", "42");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendMasterAlert("<b>x</b>")).toBe("sent");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toMatchObject({ chat_id: "42", text: "<b>x</b>" });
    expect(body.parse_mode).toBeUndefined();
  });

  it("swallows a network error without leaking the token", async () => {
    vi.stubEnv("MASTER_TELEGRAM_BOT_TOKEN", "123:secret");
    vi.stubEnv("MASTER_TELEGRAM_CHAT_ID", "42");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("https://api.telegram.org/bot123:secret/x")));
    expect(await sendMasterAlert("hi")).toBe("failed");
    expect(JSON.stringify((console.error as unknown as { mock: unknown }).mock)).not.toContain("secret");
  });

  it("reports a refused request as failed", async () => {
    vi.stubEnv("MASTER_TELEGRAM_BOT_TOKEN", "123:abc");
    vi.stubEnv("MASTER_TELEGRAM_CHAT_ID", "42");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    expect(await sendMasterAlert("hi")).toBe("failed");
  });
});

describe("buildAccessAlertText", () => {
  it("includes who, when, where and device, in Lisbon time", () => {
    const text = buildAccessAlertText({
      reason: "new_country",
      username: "maria",
      at: new Date("2026-12-07T12:30:00Z"),
      ip: "1.2.3.4",
      geo: { country: "PT", region: "11", city: "Lisbon" },
      browser: "Chrome",
      os: "Android",
      device: "mobile",
    });
    expect(text).toContain("new country");
    expect(text).toContain("User: maria");
    expect(text).toContain("12:30");
    expect(text).toContain("IP: 1.2.3.4");
    expect(text).toContain("Lisbon, PT");
    expect(text).toContain("Chrome on Android (mobile)");
  });

  it("shows Unknown location and never a password field", () => {
    const text = buildAccessAlertText({
      reason: "lockout",
      username: "x".repeat(300),
      at: new Date(),
      ip: "unknown",
      geo: { country: null, region: null, city: null },
      browser: "Unknown",
      os: "Unknown",
      device: "unknown",
    });
    expect(text).toContain("Where: Unknown");
    expect(text.toLowerCase()).not.toContain("password");
    expect(text.split("\n")[1].length).toBeLessThan(120);
  });
});
