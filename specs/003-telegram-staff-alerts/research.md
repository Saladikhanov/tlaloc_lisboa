# Research: Telegram alerts for staff

## 1. Transport: Bot API via `fetch`, no library
- **Decision**: `POST https://api.telegram.org/bot<TOKEN>/sendMessage` with JSON body.
- **Rationale**: One endpoint, one call; Constitution VIII forbids a new dependency without need.
- **Alternatives**: `node-telegram-bot-api` / `grammy` (heavy, built for long-polling bots; unnecessary for one-way sends).

## 2. Confirm action: inline URL button
- **Decision**: `reply_markup.inline_keyboard = [[{ text: "Confirm", url }]]`.
- **Rationale**: Reuses the existing signed confirm link; no webhook, no new public mutation surface. A URL button is also not prefetched by Telegram's link-preview crawler, unlike a bare link in the text. This matters because the confirm endpoint is a GET that changes state.
- **Alternatives**: callback button (needs a public webhook with secret verification and user authorization) rejected as out of scope; bare link in text rejected (preview prefetch could auto-confirm).

## 3. HTTPS-only button URLs
- **Finding**: Telegram answers `400 BUTTON_URL_INVALID` for `http://localhost`-style URLs.
- **Decision**: If the resolved base URL is not `https://`, send the message without the button and log a warning. Production (Vercel/HTTPS) is unaffected.
- **Consequence**: Local testing shows the text only; the button is verified on a deployed/preview URL or with an HTTPS tunnel via `APP_BASE_URL`.

## 4. Message formatting and injection
- **Decision**: No `parse_mode` (plain text). Guest text can contain `<`, `*`, `_`, backticks with no effect and needs no escaping. Truncate notes to 500 chars and total text to under 4096.
- **Rationale**: FR-008 with the least code. Telegram auto-links plain URLs and phone numbers in text, which is acceptable and harmless.

## 5. Failure isolation
- **Decision**: The helper wraps everything in try/catch and returns `{channel:"telegram", sent:false, reason}`; `AbortSignal.timeout(5000)` bounds the wait. It is placed in the routes' existing `Promise.all`, so it runs concurrently with email/WhatsApp.
- **Rationale**: FR-005 and Constitution IV. 5 s keeps total request time bounded.
- **Alternatives**: fire-and-forget (unreliable on serverless: the function can freeze before the request completes).

## 6. Logging without leaking secrets
- **Decision**: `console.warn("[telegram] skipped: ...")` / `"[telegram] failed: <status> <description>"`. Never log the URL (it contains the bot token), the confirm link (it contains a signed token), or full error objects from `fetch`.

## 7. v2 confirm support
- **Finding**: `/api/reservations/confirm` calls the v1 `updateReservationStatus`; v2 has `updateReservationV2Status` already.
- **Decision**: Add `/api/reservations-v2/confirm` reusing `verifyReservationConfirmToken` and add `createReservationV2ConfirmUrl`. Same token format and TTL (24 h).

## 8. Channel naming
- **Decision**: Extend `NotificationStatus.channel` with `"telegram"` so the existing `notifications` array in the 201 response reports it.
