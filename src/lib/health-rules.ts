import { isAdminArea, type AdminArea } from "@/lib/admin-areas";

// Feature 018: pure rules for the health watch (redaction, grouping, validation). No database, no network.

export type ProblemKind = "reservation_failed" | "server_error" | "notification_failed" | "admin_client_error" | "admin_api_error";
export type Severity = "urgent" | "normal";

export const ALERT_REPEAT_MINUTES = 15;
export const MAX_MESSAGE = 200;
export const MAX_PLACE = 200;
export const CLIENT_REPORTS_PER_MINUTE = 10;

/** Masks anything that could identify a guest or carry a secret, then cuts the text to 200 characters. */
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const TOKEN = /\b[A-Za-z0-9_-]{28,}\b/g;
const NUMBER = /\+?\d[\d\s().-]{6,}\d/g;
const SPACES = /\s+/g;

export function redact(message: unknown): string {
  const text = typeof message === "string" ? message : message instanceof Error ? message.message : "";
  return text
    .replace(EMAIL, "[email]")
    .replace(TOKEN, "[token]")
    .replace(NUMBER, "[number]")
    .replace(SPACES, " ")
    .trim()
    .slice(0, MAX_MESSAGE);
}

const idLike = /^(c[a-z0-9]{20,}|[0-9a-f]{8}-[0-9a-f-]{27}|[0-9a-f]{16,}|\d+)$/i;

/** A route path without its query string and with ids replaced by :id, so one failing route groups as one problem. */
export function maskPath(path: unknown): string {
  const raw = typeof path === "string" ? path.split("?")[0].split("#")[0] : "";
  return raw
    .split("/")
    .map((segment) => (idLike.test(segment) ? ":id" : segment))
    .join("/")
    .slice(0, MAX_PLACE);
}

export const problemKey = (kind: string, place: string, errorName: string) => `${kind}|${place}|${errorName}`.slice(0, 300);

type AlertState = { status: string; lastAlertAt: Date | null } | null;

/** First occurrence, a reopened problem, or at most one follow-up per 15 minutes while it continues. */
export function shouldAlert(existing: AlertState, now = new Date()): boolean {
  if (!existing || existing.status !== "open" || !existing.lastAlertAt) return true;
  return now.getTime() - existing.lastAlertAt.getTime() >= ALERT_REPEAT_MINUTES * 60_000;
}

export type ClientReport = { kind: "admin_client_error" | "admin_api_error"; area: AdminArea; place: string; message: string };

/** Validates a report sent from the browser. Returns null for anything that is not clearly one of ours. */
export function validateClientReport(body: unknown): ClientReport | null {
  if (!body || typeof body !== "object") return null;
  const input = body as Record<string, unknown>;
  if (input.kind !== "client_error" && input.kind !== "api_error") return null;
  if (!isAdminArea(input.area)) return null;
  if (input.kind === "api_error") {
    const status = Number(input.status);
    if (!Number.isInteger(status) || status < 500 || status > 599) return null;
  }
  const place = maskPath(input.place) || "(unknown)";
  const detail = redact(input.message);
  const message = input.kind === "api_error" ? `${input.status} ${detail}`.trim() : detail || "Screen error";
  return { kind: input.kind === "api_error" ? "admin_api_error" : "admin_client_error", area: input.area, place, message: message.slice(0, MAX_MESSAGE) };
}

/** Sliding one-minute allowance per key (here: the signed-in session). In memory, so approximate across server instances. */
export function allowReport(hits: Map<string, number[]>, key: string, now = Date.now(), max = CLIENT_REPORTS_PER_MINUTE): boolean {
  const recent = (hits.get(key) ?? []).filter((time) => now - time < 60_000);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 500) for (const [k, times] of hits) if (times.every((time) => now - time >= 60_000)) hits.delete(k);
  return true;
}

const kindTitle: Record<ProblemKind, string> = {
  reservation_failed: "A reservation failed to save",
  server_error: "Server error",
  notification_failed: "A notification failed to send",
  admin_client_error: "Back office screen error",
  admin_api_error: "Back office request failed",
};

export function buildProblemText(input: {
  kind: ProblemKind;
  severity: Severity;
  place: string;
  message: string;
  count: number;
  firstSeenAt: Date;
  username?: string | null;
  repeat: boolean;
}): string {
  const lines = [
    `${input.severity === "urgent" ? "URGENT: " : ""}${kindTitle[input.kind]}`,
    `Where: ${input.place}`,
    `What: ${input.message || "(no message)"}`,
  ];
  if (input.username) lines.push(`User: ${input.username.slice(0, 100)}`);
  if (input.kind === "notification_failed") lines.push("The reservation itself is saved.");
  if (input.repeat) lines.push(`Still happening: ${input.count} times since ${input.firstSeenAt.toISOString().slice(0, 16).replace("T", " ")} UTC`);
  return lines.join("\n");
}
