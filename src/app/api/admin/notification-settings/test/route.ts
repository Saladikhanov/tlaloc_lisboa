import { NextResponse } from "next/server";
import { isAdminRequestAuthenticated } from "@/lib/admin-request";
import { maskEmail } from "@/lib/notification-status";
import { getNotificationSettings, resolveStaffRecipients } from "@/lib/notification-settings-store";
import { sendStaffTestEmail, sendTelegramTestMessage } from "@/lib/notifications";

const noStore = { "Cache-Control": "no-store" };

// Sends a clearly marked test to one staff channel. In-app is tested in the browser.
export async function POST(request: Request) {
  if (!(await isAdminRequestAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { channel?: unknown } | null;

  if (body?.channel === "telegram") {
    const result = await sendTelegramTestMessage();
    return NextResponse.json(
      { sent: result.sent, ...(result.reason ? { reason: result.reason } : {}) },
      { headers: noStore },
    );
  }

  if (body?.channel === "email") {
    const saved = (await getNotificationSettings()).email.recipients;
    const to = resolveStaffRecipients(saved);
    const result = await sendStaffTestEmail(to);
    // Addresses staff typed are shown in full; the server default only partly hidden.
    const shown = saved.length > 0 ? saved : to.map(maskEmail);
    return NextResponse.json(
      {
        sent: result.sent,
        ...(result.sent ? { to: shown } : {}),
        ...(result.reason ? { reason: result.reason } : {}),
      },
      { headers: noStore },
    );
  }

  return NextResponse.json({ error: "Choose telegram or email." }, { status: 400 });
}
