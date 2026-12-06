import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAdminSessionCookieName, getAdminSessionRole } from "@/lib/admin-auth";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(getAdminSessionCookieName())?.value;
  const role = getAdminSessionRole(token);
  return NextResponse.json({
    authenticated: role !== null,
    ...(role ? { role } : {}),
  });
}
