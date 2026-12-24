# Research: Restaurant closures

## R1. New model, separate from time-window blocks
- **Decision**: new `RestaurantClosure` table. `ReservationClosure` (per-day time windows) is untouched.
- **Rationale**: a closure is public, has a range and a reason; a block is internal and hourly.
- **Alternatives**: one `ReservationClosure` row per day (cannot group, edit or announce a range).

## R2. One place decides availability
- **Decision**: `reservation-availability.ts` also loads closures; a closed day has no slots, and the month view marks it unavailable.
- **Rationale**: the date picker, `POST /api/reservations` and the 019 assistant all go through it, so FR-010 holds with one change.
- **Note**: manual bookings added by staff (`POST /api/admin/reservations`) do not check availability today. That stays: staff can override.

## R3. Freshness of public pages
- **Decision**: keep the current caching and call `revalidatePath("/[locale]", "layout")` and `revalidatePath("/llms.txt")` after every closure change. Date-based visibility (notice start and end) relies on the existing 60 s revalidation; llms.txt on its hourly one.
- **Rationale**: meets SC-003 without making pages dynamic.
- **Check in implementation**: verify on a production build that both paths refresh, including from the webhook route.

## R4. Telegram commands
- **Decision**: webhook on the existing staff bot: `POST /api/telegram/webhook`, registered with `setWebhook` and a `secret_token`. No library; `fetch` as today.
- **Rationale**: fits serverless hosting; polling would need a running process.
- **Security**: compare the `X-Telegram-Bot-Api-Secret-Token` header in constant time; allow only user ids in `TELEGRAM_ADMIN_USER_IDS`; both unset means the route answers 404.
- **Consequence**: once a webhook is set, `getUpdates` stops working for this bot (used in the 003 quickstart to find the chat id).

## R5. Confirm step
- **Decision**: `TelegramPendingAction` row; the button carries only its id. Claim it with one conditional update (unused, not expired, same user).
- **Rationale**: serverless instances share no memory; a single update gives "at most once".
- **Alternatives**: signed data in the button (cannot stop a double tap).

## R6. No overlapping closures
- **Decision**: check and write inside one serializable transaction.
- **Alternatives**: database exclusion constraint (needs an extension and raw SQL).

## R7. Reopening
- **Decision**: the back office reopens today's `sudden` closure: started today, delete; started earlier, set the last day to yesterday. Telegram `/open` also deletes upcoming one-day closures made from Telegram.
- **Rationale**: past closed days stay on record.

## R11. Picking a day in Telegram
- **Decision**: buttons for the next 14 days; today becomes `sudden`, a later day `other`.
- **Rationale**: no typing and no date mistakes; longer periods belong in the back office.
- **Alternatives**: today only (too limited); typed date ranges (error-prone).

## R8. Staff message metering
- **Decision**: record closure messages as `staff_alert` in message usage; bot replies to commands are not recorded.
- **Rationale**: no change to the Usage tab. A price per Telegram message, if set, applies to closure alerts too.

## R9. Who did it
- **Decision**: username from `getSessionUsername(sessionId)`; "back office" for old sessions without an id; Telegram first name and id for bot actions.

## R10. Festive style
- **Decision**: CSS and inline SVG tree with the existing `mascot_logo.webp`, using tokens in `globals.css`. No new images, libraries or emoji (design.md). Built with the `frontend-design` skill.
- **Note**: the mascot file has a black square behind it, so it is shown as a circle.
