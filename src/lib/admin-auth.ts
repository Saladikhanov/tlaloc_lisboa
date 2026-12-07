import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const ADMIN_SESSION_COOKIE = "tlaloc_admin_session";
const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 hours
const KEY_LENGTH = 64;
const scrypt = promisify(scryptCallback);

function getSessionSecret(): string {
  return process.env.ADMIN_SESSION_SECRET ?? "dev-admin-session-secret-change-me";
}

function safeEqual(value: string, expected: string): boolean {
  const valueBuffer = Buffer.from(value);
  const expectedBuffer = Buffer.from(expected);

  if (valueBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(valueBuffer, expectedBuffer);
}

function signPayload(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function isAdminAuthConfigured(): boolean {
  return Boolean(process.env.ADMIN_SESSION_SECRET || process.env.NODE_ENV !== "production");
}

export type AdminRole = "admin" | "developer";

// Token formats. Old ones stay valid so nobody is signed out on deploy:
//   admin      `<expiry>.<signature>`                 signed over "admin:<expiry>"
//   developer  `<expiry>.developer.<signature>`       signed over "developer:<expiry>"
// New sign-ins carry a session id so the access log (feature 018) can tie visits to one session:
//   `<expiry>.<role>.<sid>.<signature>`               signed over "<role>:<expiry>:<sid>"
export function createAdminSessionToken(role: AdminRole = "admin", sessionId?: string): string {
  const expiresAtSeconds = Math.floor(Date.now() / 1000) + ADMIN_SESSION_TTL_SECONDS;
  if (sessionId) {
    const signature = signPayload(`${role}:${expiresAtSeconds}:${sessionId}`, getSessionSecret());
    return `${expiresAtSeconds}.${role}.${sessionId}.${signature}`;
  }
  const signature = signPayload(`${role}:${expiresAtSeconds}`, getSessionSecret());
  return role === "developer"
    ? `${expiresAtSeconds}.developer.${signature}`
    : `${expiresAtSeconds}.${signature}`;
}

export type AdminSessionInfo = { role: AdminRole; sessionId: string | null };

const isRole = (value: string): value is AdminRole => value === "admin" || value === "developer";

export function getAdminSessionInfo(token?: string): AdminSessionInfo | null {
  if (!token) {
    return null;
  }

  const parts = token.split(".");
  if (parts.length < 2 || parts.length > 4) {
    return null;
  }

  const expiresAtRaw = parts[0];
  const signature = parts[parts.length - 1];
  let role: AdminRole = "admin";
  let sessionId: string | null = null;

  if (parts.length === 3) {
    if (parts[1] !== "developer") return null;
    role = "developer";
  } else if (parts.length === 4) {
    if (!isRole(parts[1]) || !parts[2]) return null;
    role = parts[1];
    sessionId = parts[2];
  }

  const expiresAtSeconds = Number(expiresAtRaw);
  if (!expiresAtRaw || !signature || !Number.isFinite(expiresAtSeconds)) {
    return null;
  }

  if (expiresAtSeconds <= Math.floor(Date.now() / 1000)) {
    return null;
  }

  const payload = sessionId ? `${role}:${expiresAtRaw}:${sessionId}` : `${role}:${expiresAtRaw}`;
  const expectedSignature = signPayload(payload, getSessionSecret());
  return safeEqual(signature, expectedSignature) ? { role, sessionId } : null;
}

export function getAdminSessionRole(token?: string): AdminRole | null {
  return getAdminSessionInfo(token)?.role ?? null;
}

export function verifyAdminSessionToken(token?: string): boolean {
  return getAdminSessionRole(token) !== null;
}

export function getAdminSessionCookieName(): string {
  return ADMIN_SESSION_COOKIE;
}

export function getAdminSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ADMIN_SESSION_TTL_SECONDS,
  };
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = (await scrypt(password, salt, KEY_LENGTH)) as Buffer;
  return `${salt}:${derivedKey.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, key] = stored.split(":");
  if (!salt || !key) {
    return false;
  }

  const derivedKey = (await scrypt(password, salt, KEY_LENGTH)) as Buffer;
  return safeEqual(derivedKey.toString("hex"), key);
}
