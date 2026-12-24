# Tláloc Design Direction

Status: **v1 implemented** (2026-10-31). Scope: public site (landing, menu, reservation flow).
The admin back office stays plain and consistent, and only adopts the new tokens.

## Why we're changing
The current look is a near-black brown base (`#130800`, cards `#2a1505`/`#3a1f0b`) with
orange/gold accents, Bebas Neue + Pacifico, and a dark page that dulls our bright daylight
photos. The goal is a site that looks made for this restaurant, not a template.

## Concept: "Daylight + Lluvia"
A light, photo-first site (our photos are bright: pale wood, black slate, green salsa,
watermelon-pink margarita) anchored by deep rain-teal. Tláloc is the rain god, and the
mascot fish's cyan is the brand color. Chile red is the single hot accent. The mascot is
the one memorable element; everything else stays quiet.

## Palette (contrast verified against WCAG 2.1)

| Token | Hex | Role |
|---|---|---|
| `--paper` | `#FBFBF8` | page background |
| `--teal` | `#0A2B36` | text, nav, footer, reservation band |
| `--teal-mid` | `#12404F` | raised surfaces on teal |
| `--cyan` | `#27A9D8` | mascot blue; accents **on teal only** |
| `--chile` | `#D62F25` | primary action, the one hot accent |
| `--lime` | `#C9E265` | small highlights, status, focus accents on teal |
| `--agave` | `#1F6B4A` | secondary, vegetarian marker |
| `--muted` | `#4F6168` | secondary text on paper |

Verified pairs: teal on paper 14.4 · paper on teal 14.4 · muted on paper 6.3 ·
white on chile 4.9 · chile on paper 4.7 · cyan on teal 5.5 · lime on teal 10.3 ·
agave on paper 6.2.

Rules from the check:
- Never use cyan as text or a line on `--paper` (2.6:1, fails). Use it on teal or as a large fill.
- Chile on teal is large text only (3.0:1). Don't use it for small text there.
- Muted text on teal fails (2.3:1). On teal, use paper at full or ~80% opacity.
- Re-run contrast whenever a hex changes.

## Typography
- Replace Bebas Neue + Pacifico (template cliché). **Decided 2026-10-31:** Bricolage Grotesque
  (headings, `--font-display`) + Figtree (body, `--font-body`), loaded in `src/app/layout.tsx`
  and exposed on `<html>`. The admin uses the same two fonts; Geist and Bebas were removed with the legacy look.
- Two families at most: one characterful grotesk for headings, one clean text sans.
  Fallback if Bricolage ever disappoints with the wordmark: Familjen Grotesk for headings.
- Must support Portuguese diacritics (á, ã, ç, õ) and the accent in "Tláloc".
- Body line length under 80 characters; sentence case for headings and buttons.

## Layout and imagery
- Real photography full-bleed; no stock, no gradient washes.
- The hero opens with a real dish photo and the name, not a stat row.
- No identical rounded-card grid, no emoji, no tracked ALL-CAPS eyebrow above every heading.
- Numbering only for real sequences (e.g. reservation steps).
- Motion: one orchestrated moment at most; motion that answers a user action is fine.
  Respect `prefers-reduced-motion`.
- Mascot: used large and sparingly, with a job (closed-today, booking confirmed, empty states).

## Shape and the glass layer
- Page content is square: blocks and photos have no radius; buttons and inputs use 2px.
- The glass layer is the exception and is rounded: the floating header (16px), its circular
  logo, the pill language switch, the rounded menu button and the mobile menu sheet.
- The floating controls (Jump to, scroll to top, the jump sheet) use the same glass, radius and
  shadow as the header.
- The header is light liquid glass (about 72% white over a strong blur) with teal text; the
  active page is shown with a chile underline, not color alone.

## Copy
- Plain, specific, bilingual (en/pt) with the same meaning in both.
- Remove leftover dev/SEO-filler copy from `messages/*.json` as part of the redesign
  (e.g. `Home.title`/`body` about "one project: QR menu, reservations…", the emoji discount banner).
- Buttons name the action ("Book a table"); errors say how to fix the problem.

## Quality floor
Responsive down to small phones, visible `:focus-visible`, AA contrast, reduced motion,
no layout shift from images. After building, audit with `web-design-guidelines` and
`vercel-react-best-practices`.

## Decisions made while building
- **Mascot:** shown as a circle (the file has a black square behind it, no transparency), in the
  header, the closed-state status, the success modal and the not-found and error pages.
- **Color fields:** lime for the landing hero, booking and status pages; teal for the visit band
  and footer; chile red only for the main action; menu category bands rotate lime, chile, teal, cyan.
- **Taco progress bar:** kept on the booking page with its original looping bob and sway; it only
  animates when the visitor allows motion.
- **Photos:** the two gallery photos with children are approved by the parents.

## Open decisions
- **High-resolution mascot:** the 512 px app icon is a blurry upscale of a 200 px file; a vector or
  large transparent version would fix the icons and allow a cleaner mascot everywhere.
- **Hero photo:** the five existing photos work; a dedicated hero shot is optional.

## Admin back office
Calm, dense work tool on its own tokens in `src/app/admin/admin.css` (scope `.admin-ui`); the
contract is `specs/002-admin-redesign/contracts/admin-ui-contract.md`.
- **Themes:** light, dark or system (switch in the bar and the phone More sheet). The choice is
  stored in the browser and applied before first paint as `data-admin-theme` on `<html>`; the
  browser bar color follows it. The public site stays light only.
- **Tokens:** `--a-bg`, `--a-surface`, `--a-surface-2`, `--a-text`, `--a-muted`, `--a-line`,
  `--a-accent` (main actions, selected states), `--a-danger` (destructive confirms and the "now"
  marker only), status pairs (new, unread, confirmed, cancelled, no-show, warning), glass and shadow.
  Every pair is checked by `node scripts/check-contrast.mjs`.
- **Navigation:** top bar on desktop, bottom bar plus a More sheet on phones. Tabs and addresses are
  unchanged (`/admin?tab=today|reservations|calendar|metrics|rewards|menu|security|hours`).
- **Statuses and alerts:** every status chip and alert has a text label and an icon or shape, never
  color alone. Alert styles (green, orange, neutral) map to the confirmed, warning and surface-2 tokens.
- **Shape:** content is square-ish (6px); floating layers (bars, toasts, dialogs) are rounded glass.
- **Live alerts:** the open admin polls `/api/admin/reservations/new` (30 s visible, 2 min hidden,
  and right away when the tab comes back). There is no server stream: it cannot cross server
  instances after a deploy and holds a function open, which uses compute memory. Each booking
  alerts once.
- **Dialogs:** use `AdminDialog` (focus moves in, Tab wraps, Escape closes, focus returns).

## Emails (feature 004)
Reservation emails (guest "received" in en/pt, staff "new request" with a Confirm button) follow the
public site, adapted to what mail clients can do. Source: `src/lib/email-templates.ts`; preview with
`node scripts/preview-emails.mjs <dir>`.
- **Look:** teal header band with the mascot (48px circle) and the Tláloc name, paper card on a
  `--paper-2` page, hairline detail rows under a 2px teal rule, teal footer with address, phone and site.
  Square content, 2px button radius, chile Confirm button, no gradients, emoji or shadows.
- **Type:** a system sans-serif (Helvetica Neue, Helvetica, Arial). Bricolage Grotesque and Figtree are
  not reliably loaded in mail apps, so the hierarchy (bold 26px headline, 16px body, 14px muted labels)
  carries the identity instead.
- **Dark mode:** `prefers-color-scheme: dark` swaps to a teal page, `--teal-mid` card and paper text; the
  button stays chile; links turn lime. Pairs are checked in `scripts/check-contrast.mjs`.
- **Logo:** `icon-192.png` from the public site URL (PNG, since WebP is not safe in mail). It cannot load
  from localhost; the "Tláloc" text beside it keeps the header branded when images are blocked.
- **Dates** are written out in the guest's language (for example "sábado, 19 de dezembro de 2026").
- **Safety:** every guest-supplied value is HTML-escaped and notes are cut at 500 characters. Sending is
  best-effort: a failure is logged as `[email] failed: ...` and never fails the booking.

## Confirmation page (feature 005)
Staff reach `/{locale}/confirm/{token}` from the Confirm button in the alert email and the
Telegram message. Opening it never changes the booking; the button on the page does.
- **Review:** quiet page, no cards: heading, one line ("Nothing changes until you press the button"), a
  details list with hairline rows under a 2px teal rule, and a chile Confirm button (full width on phones).
- **Success:** the lime `status-band` with the mascot, the one "booking confirmed" moment the mascot is
  kept for. Labels use teal there because muted grey would drop under 4.5:1 on lime.
- **Other states** (already confirmed, invalid or expired, not found, cancelled, no-show, archived,
  error with Try again) use the same quiet layout and say what happened and what to do next.
- Token in the path (not the query) so the language switch keeps it; `noindex`, no referrer, generic head.

## Guest confirmation email (feature 006)

- The guest gets a "Reservation confirmed" email (en/pt by booking language) the first time a reservation becomes confirmed, from the staff confirmation page or the admin status buttons. It reuses the feature 004 layout and palette; there is no button, only the details and the restaurant contact in the footer.
- The email field on the booking form stays optional, with a benefit hint ("optional, for an instant confirmation"). Staff see "No email, contact by phone" on the confirmation page and on the admin reservation card when there is none (text, never colour alone).
- Once per reservation: `guestConfirmationEmailSentAt` is claimed atomically before sending and released if the send fails. Sending runs after the response and never affects the confirmation.

## Notification center (feature 007)

- Admin tab "Notifications": one card per staff alert channel (Telegram, email, in the back office), each with an on/off switch, its state in words ("On and ready", "On, not set up", "Off"; the tick and "!" prefixes keep it readable without colour), a "Send test" button with the result announced politely, and a warning panel when a channel is on but not set up or when every channel is off.
- The email card also holds the staff recipient list (max 5, added and removed in place, validated, the server default shown masked when none is saved). The in-app card holds banner, sound and desktop switches plus this device's browser permission and an "Allow on this device" action.
- Settings are stored centrally (`NotificationPreference`); the alert colour stays per browser in Settings. Turning a channel off only stops staff alerts, never the booking, guest emails or the Confirm links. The reservation list always updates live.

## Usage tab (feature 009)
- Admin tab "Usage", visible to every admin: a billing-period picker (default the current period), an invoice card (base fee, each channel as count × price, total; a heavy rule above the total, no colour carrying meaning) and a "Messages sent" table by channel and kind with tests in their own column. A channel without configuration shows the words "not set up".
- Only the developer account also sees the Pricing card (base fee, billing day, three prices). The role is enforced by the server; the form is hidden for normal admins.
- Lines are rounded to cents and the total is the sum of the lines, so what is on screen always adds up.
- Invoice lines for everyone: the base fee for that period (a scheduled fee change shows as a notice), one-off extra charges, and each channel with messages. "What the base fee covers" lists cost lines in fixed columns (name, amount right-aligned, "per month"), a "Platform setup" line while the setup is being paid off, and the maintenance remainder.
- The tab intro is one plain line; it does not mention when counting started (that date is just the first recorded message and changes after a reset).
- The period card is called "Monthly summary" (it backs up the invoice issued elsewhere; it is not a legal invoice). "Print or save as PDF" uses the browser print dialog: a print stylesheet shows only that card, black on white in either theme, without controls, with an optional issuer name and footer note the developer sets in the Pricing card (empty by default, never filled in by the platform).
- "What the base fee covers" starts with a thin segmented bar (8px, rounded ends, 2px gaps) that splits the fee into its parts; each list row carries a matching swatch, so the list is the legend. Colours are the `--a-viz-1..6` and `--a-viz-other` tokens (validated for both themes); more than six parts fold into a neutral "Other". A pie or donut was not used: segments end to end compare worse than a bar, and the list already names every amount.
- A "Platform setup balance" card (price, amount left, a progress bar with text, paid off by) is visible to every admin and goes down when a month is marked paid. Free emails per period (default 3,000) are shown under the messages table.
- Admin dropdowns use their own chevron (`--a-select-arrow`, themed) with room to the edge instead of the native arrow stuck to the border.
- The Pricing card is a list of collapsed sections (Fee and billing, Scheduled fee change, Platform setup, Message prices, Free emails, Printout, What the base fee covers), each showing its current value on one line and opening only to edit, then one Save button. Period dates are chosen from a list of valid period starts for the billing day, so an invalid date cannot be entered; the server still validates everything.
- Developer only: the Pricing card (fees, scheduled fee change, setup, free emails, starting email count, three prices), the Extra charges card, Mark as paid/unpaid and Reset usage (two-step confirmation).

## Announcement area and closures (feature 020)
- `Announcements` is the area under the header of the home page. Each kind is a child using `AnnouncementStrip` Most important first. Closures are the only kind so far.
- **Strip:** a slim rounded card floating just under the header (part of the floating layer, the page layout does not move) on the home page only, from the notice date until the closure ends. Teal with a drawn tree for Christmas and New Year, plain paper for everything else.
- **Snow:** white flakes on every public page (not the back office) while a Christmas closure is announced or running. About 20 seconds, never blocks taps, off with reduced motion.
- All colour pairs are existing tokens covered by `scripts/check-contrast.mjs`.
- In the booking calendar a closed day is struck through and says why in its label; in the back office it carries the word "Closed".
