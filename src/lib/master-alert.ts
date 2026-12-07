import { formatLocation, type Geo } from "@/lib/request-context";

// Feature 018: private alerts for the master admin through their own Telegram bot (never the staff bot).
// Best-effort: no configuration means "skipped", and nothing here ever throws into a request.

const SEND_TIMEOUT_MS = 3000;

export type MasterAlertResult = "sent" | "skipped" | "failed";

export async function sendMasterAlert(text: string): Promise<MasterAlertResult> {
  const token = process.env.MASTER_TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.MASTER_TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) return "skipped";

  try {
    // Plain text on purpose: usernames are typed by anyone, so no parse_mode.
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 3500), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error("Master alert was not accepted by Telegram", response.status);
      return "failed";
    }
    return "sent";
  } catch {
    // Never log the error object: its message can contain the request URL with the bot token.
    console.error("Master alert could not be sent");
    return "failed";
  }
}

export type AccessAlertReason = "new_country" | "lockout" | "master_signin" | "owner_signin";

export type AccessAlertInput = {
  reason: AccessAlertReason;
  username: string;
  at: Date;
  ip: string;
  geo: Geo;
  browser: string;
  os: string;
  device: string;
};

const reasonTitle: Record<AccessAlertReason, string> = {
  new_country: "Sign-in from a new country",
  lockout: "Sign-in lock-out reached",
  master_signin: "Master account signed in",
  owner_signin: "Main admin account signed in",
};

const lisbonTime = (date: Date): string =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Lisbon",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);

export function buildAccessAlertText(input: AccessAlertInput): string {
  return [
    `Tláloc back office: ${reasonTitle[input.reason]}`,
    `User: ${input.username.slice(0, 100) || "(empty)"}`,
    `When: ${lisbonTime(input.at)} (Lisbon)`,
    `IP: ${input.ip}`,
    `Where: ${formatLocation(input.geo)}`,
    `Device: ${input.browser} on ${input.os} (${input.device})`,
  ].join("\n");
}
