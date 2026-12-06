# Contract: outbound Telegram sendMessage

Called by `notifications.ts` (server only).

**Request**: `POST https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage`, `Content-Type: application/json`, timeout 5 s.

```json
{
  "chat_id": "<TELEGRAM_CHAT_ID>",
  "text": "<plain text, <= 4096 chars>",
  "disable_web_page_preview": true,
  "reply_markup": {
    "inline_keyboard": [[{ "text": "Confirm", "url": "https://<host>/api/reservations[-v2]/confirm?token=..." }]]
  }
}
```

`reply_markup` is omitted when the base URL is not HTTPS.

**Success**: HTTP 200, `{ "ok": true, ... }` → `sent: true`.

**Failure**: any non-2xx, `{ "ok": false, "description": "..." }`, network error, or timeout → `sent: false`, `reason` = status + description only. Never throws.

**Logging**: `[telegram] skipped: missing TELEGRAM_BOT_TOKEN/TELEGRAM_CHAT_ID` or `[telegram] failed: <status> <description>`.
