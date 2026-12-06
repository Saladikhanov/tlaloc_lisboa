import { cookies } from "next/headers";
import {
  getAdminSessionCookieName,
  getAdminSessionRole,
  type AdminRole,
} from "@/lib/admin-auth";

export async function getAdminRequestRole(): Promise<AdminRole | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(getAdminSessionCookieName())?.value;
  return getAdminSessionRole(token);
}

export async function isAdminRequestAuthenticated(): Promise<boolean> {
  return (await getAdminRequestRole()) !== null;
}

// Only the developer account may change prices, the base fee and the billing day.
export async function isDeveloperRequest(): Promise<boolean> {
  return (await getAdminRequestRole()) === "developer";
}
