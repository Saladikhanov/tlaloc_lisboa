// Shared by the back office closure routes: who is acting, and how a result becomes a response.
import { NextResponse } from "next/server";
import { getSessionUsername } from "@/lib/admin-access-store";
import { getAdminRequestSession } from "@/lib/admin-request";
import type { ClosureResult } from "@/lib/closure-service";

/** The signed-in person's name, or null when signed out. */
export async function getClosureActor(): Promise<string | null> {
  const session = await getAdminRequestSession();
  if (!session) return null;
  const username = session.sessionId ? await getSessionUsername(session.sessionId).catch(() => null) : null;
  return username ?? "back office";
}

export async function respondWith(action: Promise<ClosureResult>, successStatus = 200): Promise<NextResponse> {
  try {
    const result = await action;
    return result.ok
      ? NextResponse.json({ data: result.closure }, { status: successStatus })
      : NextResponse.json({ error: result.error, conflict: result.conflict }, { status: result.status });
  } catch (error) {
    console.error("Closure change failed:", error);
    return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });
  }
}

export const unauthorized = () => NextResponse.json({ error: "Unauthorized" }, { status: 401 });
