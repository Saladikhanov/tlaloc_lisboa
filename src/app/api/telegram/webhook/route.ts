import { createHash, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { reportProblemLater } from "@/lib/health-report";
import { parseAllowedIds, parseUpdate } from "@/lib/telegram-commands";
import { handleBotEvent } from "@/lib/telegram-handler";

// Hashing first gives both sides the same length, which the constant-time compare needs.
const digest = (value: string) => createHash("sha256").update(value).digest();

export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const allowed = parseAllowedIds(process.env.TELEGRAM_ADMIN_USER_IDS);
  if (!secret || allowed.length === 0) {
    return new NextResponse(null, { status: 404 });
  }
  const given = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!timingSafeEqual(digest(given), digest(secret))) {
    return new NextResponse(null, { status: 401 });
  }

  // From here on the answer is always 200, so Telegram does not send the same tap again.
  const event = parseUpdate(await request.json().catch(() => null));
  if (event && allowed.includes(event.user.id)) {
    try {
      await handleBotEvent(event);
    } catch (error) {
      reportProblemLater({
        kind: "server_error",
        place: "/api/telegram/webhook",
        message: error instanceof Error ? error.message : "Unknown error",
        errorName: error instanceof Error ? error.name : "Error",
        severity: "normal",
      });
    }
  }
  return NextResponse.json({ ok: true });
}
