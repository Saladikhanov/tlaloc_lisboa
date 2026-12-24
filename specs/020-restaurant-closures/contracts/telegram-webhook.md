# Contract: `POST /api/telegram/webhook`

## Checks, in order
1. Secret or allowlist not configured: `404`.
2. Wrong or missing `X-Telegram-Bot-Api-Secret-Token`: `401`.
3. Sender id not in `TELEGRAM_ADMIN_USER_IDS`: `200`, no reply, no change.
4. Anything other than the commands and buttons below: `200`, ignored.
After step 2 the answer is always `200`, so Telegram does not resend; failures are logged and reported to health.

## Commands (also with `@BotName` suffix), in the chat they were sent from
| Command | Reply |
|---|---|
| `/close` | "Which day?" with a button for each of the next 14 days (today included), two per row. Days in a closure or on a closed weekday are left out. |
| `/open` | "Which day?" with a button for each reopenable day, or "There is nothing to reopen from here. Use the back office." |

Reopenable: a `sudden` closure covering today, or a one-day closure made from Telegram that has not passed.

No guest names or phone numbers are ever sent in replies.

## Command menu (FR-025)
`scripts/telegram-webhook.mjs` also calls `setMyCommands` with scope `chat` for `TELEGRAM_CHAT_ID`:
`close` "Close a day", `open` "Reopen a day".
Everyone in the group sees the menu; only the allowlist can use it. In a private chat with the bot, allowed users type the command.

## Buttons
| `callback_data` | Effect |
|---|---|
| `p:c:<date>` / `p:o:<date>` | Day picked to close or reopen: check the date is still valid, create a pending action, edit the message to "Close <date>? <n> bookings exist." (or "Reopen <date>?") with Confirm and Cancel |
| `c:<pendingId>` | Confirm |
| `x:<pendingId>` | Cancel |

Always call `answerCallbackQuery`. Success edits the message and removes the buttons. A day no longer valid, or a
used, expired or someone else's pending action: "Expired, send the command again." and no change.

## Staff group message (FR-020)
"Closure added: 24 Dec to 27 Dec (Christmas and New Year). By <who>." or "Closure removed: …".
Sent from back office and bot changes, only if the Telegram channel is on. Edits to dates count as added.
