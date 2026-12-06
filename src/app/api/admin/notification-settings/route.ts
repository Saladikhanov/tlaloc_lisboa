import { NextResponse } from "next/server";
import { isAdminRequestAuthenticated } from "@/lib/admin-request";
import { getNotificationState } from "@/lib/notification-status";
import {
  NotificationSettingsError,
  saveNotificationSetting,
} from "@/lib/notification-settings-store";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  if (!(await isAdminRequestAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({ data: await getNotificationState() }, { headers: noStore });
}

export async function PATCH(request: Request) {
  if (!(await isAdminRequestAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    event?: unknown;
    channel?: unknown;
    enabled?: unknown;
    options?: unknown;
  } | null;
  if (!body || typeof body.channel !== "string") {
    return NextResponse.json({ error: "Choose a channel." }, { status: 400 });
  }

  try {
    await saveNotificationSetting({
      event: typeof body.event === "string" ? body.event : undefined,
      channel: body.channel,
      enabled: body.enabled,
      options: body.options,
    });
    return NextResponse.json({ data: await getNotificationState() }, { headers: noStore });
  } catch (error) {
    if (error instanceof NotificationSettingsError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Could not save settings." }, { status: 500 });
  }
}
