# Data Model: Telegram alerts for staff

No database or schema change. Nothing is persisted.

## Configuration (environment)

| Variable | Required | Meaning |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | to enable | Bot token from @BotFather. Secret. |
| `TELEGRAM_CHAT_ID` | to enable | Staff group id (negative number for groups). |

If either is empty, the channel is "skipped" (warning logged).

## Staff alert message (transient)

Plain text, English, built from the saved reservation:

```
New reservation request
Name: <name>
Date: <YYYY-MM-DD>   Time: <HH:MM>
Guests: <n>
Phone: <phone>
Notes: <notes or ->
```

- v1 name = first + last name; notes = occasion and notes combined. v2 name = full name; notes = other info.
- Empty values render as `-`. Notes truncated to 500 characters.
- Attached button: **Confirm** → signed confirm URL (24 h), omitted when the base URL is not HTTPS.

## Status returned to the route

`{ channel: "telegram", sent: boolean, reason?: string }`, appended to the existing `notifications` array.
