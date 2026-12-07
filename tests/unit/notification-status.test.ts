import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/notification-settings-store", () => ({
  getNotificationSettings: vi.fn(),
}));

import {
  buildNotificationState,
  emailSenderConfigured,
  emailStatus,
  maskEmail,
  telegramStatus,
} from "@/lib/notification-status";

const ENV_NAMES = [
  "TELEGRAM_BOT_TOKEN",
  "TELEGRAM_CHAT_ID",
  "SMTP_HOST",
  "SMTP_USER",
  "SMTP_PASS",
  "SMTP_FROM",
  "RESERVATION_NOTIFY_EMAIL",
];

const clearEnv = () => {
  for (const name of ENV_NAMES) vi.stubEnv(name, undefined);
};

const setSmtp = () => {
  vi.stubEnv("SMTP_HOST", "smtp.example.test");
  vi.stubEnv("SMTP_USER", "mailer");
  vi.stubEnv("SMTP_PASS", "secret-pass");
  vi.stubEnv("SMTP_FROM", "noreply@example.test");
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("maskEmail", () => {
  it("keeps the first letter and the domain", () => {
    expect(maskEmail("maria@example.com")).toBe("m***@example.com");
  });

  it("hides anything that is not an address", () => {
    expect(maskEmail("nope")).toBe("***");
    expect(maskEmail("@example.com")).toBe("***");
    expect(maskEmail("maria@")).toBe("***");
    expect(maskEmail("")).toBe("***");
  });
});

describe("telegramStatus", () => {
  it("is configured when token and chat are set", () => {
    clearEnv();
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:abc");
    vi.stubEnv("TELEGRAM_CHAT_ID", "-100");
    expect(telegramStatus()).toEqual({ configured: true, missing: [] });
  });

  it("lists what is missing", () => {
    clearEnv();
    expect(telegramStatus()).toEqual({ configured: false, missing: ["Telegram bot", "Telegram chat"] });
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:abc");
    expect(telegramStatus()).toEqual({ configured: false, missing: ["Telegram chat"] });
  });

  it("treats blank values as missing", () => {
    clearEnv();
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "   ");
    vi.stubEnv("TELEGRAM_CHAT_ID", "-100");
    expect(telegramStatus().missing).toEqual(["Telegram bot"]);
  });
});

describe("emailSenderConfigured", () => {
  it("needs host, user, password and from address", () => {
    clearEnv();
    expect(emailSenderConfigured()).toBe(false);
    setSmtp();
    expect(emailSenderConfigured()).toBe(true);
    vi.stubEnv("SMTP_FROM", "  ");
    expect(emailSenderConfigured()).toBe(false);
  });
});

describe("emailStatus", () => {
  it("reports missing sender settings and staff address", () => {
    clearEnv();
    expect(emailStatus([])).toEqual({
      configured: false,
      missing: ["Email sender settings", "Staff email address"],
      usingDefault: true,
      defaultMasked: undefined,
    });
  });

  it("is configured with a saved recipient", () => {
    clearEnv();
    setSmtp();
    expect(emailStatus(["staff@example.test"])).toMatchObject({
      configured: true,
      missing: [],
      usingDefault: false,
    });
  });

  it("falls back to the server default address, masked", () => {
    clearEnv();
    setSmtp();
    vi.stubEnv("RESERVATION_NOTIFY_EMAIL", "owner@example.test");
    expect(emailStatus([])).toEqual({
      configured: true,
      missing: [],
      usingDefault: true,
      defaultMasked: "o***@example.test",
    });
  });
});

describe("buildNotificationState", () => {
  const settings = {
    telegram: { enabled: true },
    email: { enabled: false, recipients: ["staff@example.test"] },
    in_app: { enabled: true, options: { banner: true, sound: false, desktop: true } },
  };

  it("combines saved settings with channel readiness", () => {
    clearEnv();
    setSmtp();
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:abc");
    vi.stubEnv("TELEGRAM_CHAT_ID", "-100");
    const state = buildNotificationState(settings);
    expect(state.event).toBe("new_reservation");
    expect(state.channels.telegram).toEqual({ enabled: true, configured: true, missing: [] });
    expect(state.channels.email).toMatchObject({
      enabled: false,
      recipients: ["staff@example.test"],
      configured: true,
      usingDefault: false,
    });
    expect(state.channels.in_app).toEqual({
      enabled: true,
      options: { banner: true, sound: false, desktop: true },
    });
  });

  it("never exposes tokens, passwords or the unmasked default address", () => {
    clearEnv();
    setSmtp();
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "bot-secret-token");
    vi.stubEnv("TELEGRAM_CHAT_ID", "chat-secret-id");
    vi.stubEnv("RESERVATION_NOTIFY_EMAIL", "owner@example.test");
    const text = JSON.stringify(
      buildNotificationState({ ...settings, email: { enabled: true, recipients: [] } }),
    );
    expect(text).not.toContain("bot-secret-token");
    expect(text).not.toContain("chat-secret-id");
    expect(text).not.toContain("secret-pass");
    expect(text).not.toContain("owner@example.test");
    expect(text).toContain("o***@example.test");
  });
});
