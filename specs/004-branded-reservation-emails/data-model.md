# Data Model: Branded reservation emails

No database or schema change. Nothing is persisted.

## Template input (transient)

Both flows are normalized into one shape before rendering:

| Field | Source (legacy flow) | Source (v2 / new-shape flow) | Notes |
|---|---|---|---|
| `locale` | `locale` | `locale` | `en` or `pt`; staff email is always English |
| `greetingName` | `firstName` | `fullName` | used in "Hi {name}" / "Olá {name}" |
| `fullName` | `firstName lastName` | `fullName` | details block |
| `date` | `date` | `date` | stored as YYYY-MM-DD; shown written out in the email language, falling back to the stored value if unparseable |
| `time` | `time` | `time` | as stored (HH:MM) |
| `guests` | `guests` | `guests` | string |
| `phone` | `phone` | `phone` | shown as text; `tel:` link (digits and `+` only) in staff email |
| `notes` | occasion and notes joined with " / " | `otherInfo` | optional, truncated to 500 characters |
| `confirmUrl` (staff only) | `createReservationConfirmUrl(id)` | `createReservationV2ConfirmUrl(id)` | signed, 24 h |
| `baseUrl` | resolved app base URL | same | logo and site link |

## Template output

`{ subject: string, html: string, text: string }` per email. Subjects are unchanged from today.

## Validation rules

- Every interpolated value passes through `escapeHtml`; empty optional values render as a dash (details block) or are omitted (greeting).
- `html` stays under 30 KB; `text` mirrors all details.
