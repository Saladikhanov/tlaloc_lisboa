import { after, NextResponse } from "next/server";
import {
  createAdminSessionToken,
  getAdminSessionCookieName,
  getAdminSessionCookieOptions,
  isAdminAuthConfigured,
  type AdminRole,
} from "@/lib/admin-auth";
import { getClientIp, isLoginBlocked, LOGIN_WINDOW_MINUTES, recordLoginFailure } from "@/lib/admin-login-limit";
import {
  isMasterUsername,
  isNewCountry,
  pruneOldRows,
  recordBlockedAttempt,
  recordEvent,
  startSession,
} from "@/lib/admin-access-store";
import { buildAccessAlertText, sendMasterAlert } from "@/lib/master-alert";
import { buildRequestContext } from "@/lib/request-context";
import { ensureBootstrapAdmin, ensureDeveloperAdmin, validateAdminLogin } from "@/lib/admin-user-store";

type LoginPayload = {
  username?: unknown;
  password?: unknown;
};

export async function POST(request: Request) {
  if (!isAdminAuthConfigured()) {
    return NextResponse.json(
      { error: "Admin auth is not configured. Set ADMIN_SESSION_SECRET." },
      { status: 500 },
    );
  }

  const payload = (await request.json().catch(() => null)) as LoginPayload | null;
  const username = typeof payload?.username === "string" ? payload.username.trim() : "";
  const password = typeof payload?.password === "string" ? payload.password : "";

  const ip = getClientIp(request);
  const ctx = buildRequestContext(request, ip);
  const alertText = (reason: "new_country" | "lockout" | "master_signin" | "owner_signin", name: string) =>
    buildAccessAlertText({ reason, username: name, at: new Date(), ip: ctx.ip, geo: ctx.geo, browser: ctx.browser, os: ctx.os, device: ctx.device });
  if (await isLoginBlocked(ip, username)) {
    after(() => recordBlockedAttempt(username, ctx));
    return NextResponse.json(
      { error: `Too many failed attempts. Try again in ${LOGIN_WINDOW_MINUTES} minutes.` },
      { status: 429, headers: { "Retry-After": String(LOGIN_WINDOW_MINUTES * 60) } },
    );
  }

  let role: AdminRole | null = null;
  try {
    await ensureBootstrapAdmin();
    await ensureDeveloperAdmin();

    role = await validateAdminLogin(username, password);
    if (!role) {
      const lockoutStarted = await recordLoginFailure(ip, username);
      after(async () => {
        const master = await isMasterUsername(username);
        await recordEvent({ outcome: "failed", username, role: master ? "developer" : null, ctx });
        // One message when the lock-out starts, not one per attempt.
        if (lockoutStarted) await sendMasterAlert(alertText("lockout", username));
      });
      return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
    }
  } catch {
    return NextResponse.json(
      { error: "Could not validate login. Check database connection." },
      { status: 500 },
    );
  }

  // The session id travels in the signed cookie. If the log database is unavailable the old token format is used.
  const sessionId = await startSession({ username, role, ctx });
  const token = createAdminSessionToken(role, sessionId ?? undefined);

  after(async () => {
    const newLocation = await isNewCountry(username, ctx.geo.country);
    await recordEvent({ outcome: "success", username, role, sessionId, ctx, newLocation });
    // Private alert for the master admin: a country this account has not used before, or the master account itself.
    if (newLocation) await sendMasterAlert(alertText("new_country", username));
    else if (role === "developer") await sendMasterAlert(alertText("master_signin", username));
    // The main admin account (ADMIN_USERNAME) is also watched: every sign-in is reported.
    else if (process.env.ADMIN_USERNAME?.trim() && username === process.env.ADMIN_USERNAME.trim()) {
      await sendMasterAlert(alertText("owner_signin", username));
    }
    await pruneOldRows();
  });

  const response = NextResponse.json({ ok: true });
  response.cookies.set(getAdminSessionCookieName(), token, getAdminSessionCookieOptions());
  return response;
}
