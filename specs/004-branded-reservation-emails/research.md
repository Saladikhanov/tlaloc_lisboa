# Research: Branded reservation emails

## 1. How to build the HTML
- **Decision**: Hand-written, table-based HTML with inline styles in a pure TypeScript module.
- **Rationale**: Only two emails; email clients need inline styles and tables regardless of tool. Constitution VIII forbids a new library without a stated need, and no need exists for two templates.
- **Alternatives**: MJML or React Email (extra dependency and build step for two templates); keep inline HTML in `notifications.ts` (duplicated across four functions, which is how the v1 staff email ended up unescaped).

## 2. Fonts
- **Decision**: System stack `"Helvetica Neue", Helvetica, Arial, sans-serif`; bold for headings, regular for body; same size hierarchy as the site.
- **Rationale**: Bricolage Grotesque and Figtree are not reliably loaded in Gmail/Outlook; a failed web font would shift the layout. Accepted in spec Assumptions.

## 3. Logo
- **Decision**: `icon-192.png` (PNG, not the WebP mascot, since Outlook and some Gmail paths do not render WebP) from `${APP_BASE_URL}/icon-192.png`, displayed at 48 px with a circular crop, `alt="Tláloc"`, next to a text wordmark.
- **Rationale**: Matches the site's circular mascot. In Outlook the crop is ignored (black square, small); the wordmark remains if images are blocked. The file has a black background, which sits well on the teal header.
- **Alternatives**: inline base64 image (blocked or clipped by many clients and inflates size); no logo (loses brand recognition).

## 4. Dark mode
- **Decision**: `<meta name="color-scheme" content="light dark">`, `<meta name="supported-color-schemes" content="light dark">`, and a `<style>` block with `@media (prefers-color-scheme: dark)` overrides, with inline light colors as the base.
- **Rationale**: Apple Mail and Gmail apps honor the media query; Gmail web and Outlook may auto-invert instead. The palette is chosen so both outcomes stay legible (teal/paper pairs, button color unchanged).
- **Contrast** (computed): teal on paper 14.4; muted #4F6168 on paper 6.3; white on chile 4.9; dark mode paper on #12404F about 11; light grey #C9D3D6 on #12404F about 7.4; lime on teal 10.3 for links in dark.

## 5. Confirm button in Outlook
- **Decision**: "Bulletproof" button: a table cell with `bgcolor` and an `<a>` with padding, plus the raw link as text beneath.
- **Rationale**: Outlook desktop ignores `border-radius` and some padding on links; a background-colored cell guarantees a visible, clickable block. The 2 px radius is a nicety, not a requirement.

## 6. Escaping and safety
- **Decision**: One `escapeHtml` used for every guest/staff-supplied value; notes truncated to 500 characters; links built only from server data (signed confirm URL, site base URL); phone as `tel:` with digits only.
- **Rationale**: Fixes the current v1 staff email, which puts guest text inside `<pre>` unescaped (HTML injection into a staff inbox). FR-009.

## 7. Best-effort sending and speed
- **Decision**: Build both messages, send guest and staff concurrently with `Promise.allSettled`; log a warning for any failure and return `{channel:"email", sent:false, reason}`; never throw.
- **Rationale**: Today the two `sendMail` calls are sequential and any rejection propagates to the route's `Promise.all`, returning 500 after the booking is saved (observed behavior, violates Constitution IV and FR-010). Concurrency also removes about one SMTP round trip from the response time, offsetting any added size.
- **Logging**: `[email] failed: <short reason>`; never log addresses' contents beyond what the transport error shows, and never the SMTP password.

## 8. Previewing without a mail client
- **Decision**: `scripts/preview-emails.ts` imports the pure template module and writes HTML files (guest en, guest pt, staff) to a directory given as argument; open them in Chrome at 375 px and 600 px, and with `prefers-color-scheme: dark` emulated.
- **Rationale**: Fast visual loop without sending real mail. Real-client verification (Gmail, Apple Mail, Outlook) is a manual step with a test send via Resend to the owner's inboxes.

## 9. Base URL in development
- **Decision**: Use the existing base-URL resolution (`APP_BASE_URL`, then `NEXT_PUBLIC_APP_URL`, then Vercel URL, then localhost). On localhost the logo URL is unreachable from a real mail client; the email stays readable thanks to the wordmark and alt text.
