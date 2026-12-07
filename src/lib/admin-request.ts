import { cookies } from "next/headers";
import {
  getAdminSessionCookieName,
  getAdminSessionInfo,
  getAdminSessionRole,
  type AdminSessionInfo,
  type AdminRole,
} from "@/lib/admin-auth";

export async function getAdminRequestRole(): Promise<AdminRole | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(getAdminSessionCookieName())?.value;
  return getAdminSessionRole(token);
}

// Role plus the session id carried in the cookie (null for sessions signed in before feature 018).
export async function getAdminRequestSession(): Promise<AdminSessionInfo | null> {
  const cookieStore = await cookies();
  return getAdminSessionInfo(cookieStore.get(getAdminSessionCookieName())?.value);
}

export async function isAdminRequestAuthenticated(): Promise<boolean> {
  return (await getAdminRequestRole()) !== null;
}

// Only the developer account may change prices, the base fee and the billing day.
export async function isDeveloperRequest(): Promise<boolean> {
  return (await getAdminRequestRole()) === "developer";
}

/** For master-only routes: null when allowed, otherwise the response to return (401 signed out, 403 other roles). */
export async function requireDeveloper(): Promise<Response | null> {
  const role = await getAdminRequestRole();
  if (!role) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (role !== "developer") return Response.json({ error: "Forbidden" }, { status: 403 });
  return null;
}
