import { after, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { endSession, recordEvent } from "@/lib/admin-access-store";
import { getAdminSessionCookieName, getAdminSessionInfo } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/client-ip";
import { buildRequestContext } from "@/lib/request-context";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const info = getAdminSessionInfo(cookieStore.get(getAdminSessionCookieName())?.value);
  if (info?.sessionId) {
    const sessionId = info.sessionId;
    const ctx = buildRequestContext(request, getClientIp(request));
    after(async () => {
      const ended = await endSession(sessionId);
      if (ended) {
        await recordEvent({ outcome: "signout", username: ended.username, role: ended.role, sessionId, ctx });
      }
    });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(getAdminSessionCookieName(), "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
