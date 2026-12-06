# Implementation Plan: Branded reservation emails

**Branch**: `004-branded-reservation-emails` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/004-branded-reservation-emails/spec.md`

## Summary

Replace the plain-text guest email and the amber-styled staff email with two branded, bilingual, table-based HTML emails that follow the public site design (paper, deep teal, chile red, square content, 2px buttons), each with a plain-text twin. The markup lives in one pure module, `src/lib/email-templates.ts`, with no new dependency; `notifications.ts` only supplies data and sends. The staff email gains a Confirm button for the newer reservation flow (it has none today) using the confirm route added in feature 003.

While touching these functions the plan also meets spec FR-009/FR-010, which today's code does not:
- the legacy staff email injects guest text into HTML unescaped;
- email transport errors throw and can turn a saved booking into a 500.

## Technical Context

**Language/Version**: TypeScript (strict), Node 26 locally, Vercel Node runtime

**Primary Dependencies**: none new. Existing `nodemailer` sends `html` + `text`. No MJML/React Email (see research)

**Storage**: N/A

**Testing**: no automated suite (constitution). Manual acceptance in [quickstart.md](quickstart.md); a preview script renders both emails in both languages to HTML for visual checks; `npm run lint` and `npm run build`

**Target Platform**: email clients (Gmail web/app, Apple Mail, Outlook desktop, mobile)

**Project Type**: web application (single Next.js app)

**Performance Goals**: under 0.5 s added to the booking response (SC-005); HTML under 30 KB (Gmail clips near 102 KB)

**Constraints**: inline styles + table layout; no web fonts, no CSS grid/flex, no `rgba`; AA contrast in light and dark; best-effort sending (Constitution IV)

**Scale/Scope**: 2 emails x 2 languages (staff English only) = 3 variants

## Constitution Check

| Principle | Result |
|---|---|
| I. Bilingual by default | Pass. Guest email fully en/pt, including accents ("Olá", "Tláloc"). Staff email English like today. |
| II. Thin routes, logic in `src/lib` | Pass. Routes untouched; templates are a pure `src/lib` module, sending stays in `notifications.ts`. |
| III. Secrets / admin private | Pass. No new secrets; confirm link remains the signed 24 h token; nothing sensitive is logged. |
| IV. Reservations never lost | Pass, and improved: email functions get an internal try/catch so a transport error no longer rejects the route's `Promise.all`. |
| V. Schema via migrations | N/A. |
| VI. Mobile-first / fast | Pass. Single-column 600 px layout that scales down; small HTML. |
| VII. Design system | Pass. Tokens from `docs/design.md` (paper, teal, chile, square content, 2px buttons, sentence case, no emoji/gradients). Fonts adapted for email (assumption in spec). |
| VIII. Simplicity | Pass. Hand-written template module instead of a new library; rationale in research.md. |
| Technology Constraints | Pass. Nodemailer/Resend unchanged. |

Post-design re-check: unchanged.

## Design (summary)

- 600 px centered column on paper (#FBFBF8); header band teal (#0A2B36) with the mascot (48 px circle) and "Tláloc" wordmark in paper text.
- Guest: headline "We received your reservation request" / "Recebemos o seu pedido de reserva", one calm sentence, details table (label muted, value teal, 1 px hairline rows), a small "Need to change something? Call +351 21 809 3388" line, footer band teal with address, phone, website.
- Staff: headline "New reservation request", details table, one full-width-on-mobile Confirm button (chile #D62F25, white text 4.9:1, 2 px radius), the raw link under it, footer with the guest's phone as tel link.
- Dark mode: `color-scheme: light dark` + `prefers-color-scheme: dark` overrides (teal page, #12404F card, paper text); every pair re-checked for AA. Clients that force-invert still read correctly because no information is carried by color alone.
- Full details and copy in [contracts/email-content.md](contracts/email-content.md).

## Project Structure

### Documentation (this feature)

```text
specs/004-branded-reservation-emails/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── email-content.md
└── tasks.md             # created by /speckit-tasks
```

### Source Code (repository root)

```text
src/lib/
├── email-templates.ts          # NEW, pure (no "@/" imports, so a script can load it):
│                               #   escapeHtml, buildGuestEmail, buildStaffEmail -> { subject, html, text }
├── notifications.ts            # use templates in 4 email functions (v1/v2 guest+staff),
│                               #   normalize records, send guest+staff in parallel, catch errors,
│                               #   drop now-unused summary helpers
└── reservation-confirmation.ts # export resolveAppBaseUrl (logo URL, site link)
scripts/
└── preview-emails.ts           # NEW dev tool: renders every variant to HTML files for visual checks
```

**Structure Decision**: One pure template module so the same code renders for real sends and for previews, with no framework or route needed for preview. Node 26 runs the `.ts` script directly.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| None | | |

## Notes

- **Depends on feature 003** (v2 confirm route). This branch is created from the 003 branch, so the dependency is satisfied; merge 003 first.
- **Logo availability**: the mascot is served from the public site (`/icon-192.png`). Mail clients can load it only from a public HTTPS URL, so it appears in production but not when sending from localhost; the wordmark text covers that case.
- **Subjects unchanged** (spec FR-010).
