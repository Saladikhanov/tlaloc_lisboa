# Data model

All three tables are new; nothing existing changes. Times are UTC `DateTime`.

## AdminSession
| Field | Type | Notes |
|---|---|---|
| id | String (cuid) | the session id placed in the cookie |
| username | String | |
| role | String | `admin` or `developer` |
| ip | String | |
| country, region, city | String? | from Vercel headers |
| browser, os, device | String | parsed; device is `desktop`, `mobile`, `tablet` or `unknown` |
| userAgent | String | truncated to 200 |
| startedAt | DateTime | default now |
| lastActivityAt | DateTime | updated on visits and heartbeats |
| endedAt | DateTime? | set on sign-out only |
| endReason | String? | `signed_out` |

Indexes: `(startedAt desc)`, `(username, startedAt desc)`, `(role, startedAt desc)`. Derived status: see research.

## AdminAccessEvent
| Field | Type | Notes |
|---|---|---|
| id | String (cuid) | |
| createdAt | DateTime | |
| outcome | String | `success`, `failed`, `signout`, `blocked` |
| username | String | as typed, max 100; no password ever |
| role | String? | null for failed attempts by unknown usernames |
| sessionId | String? | for success and sign-out |
| ip, country, region, city, browser, os, device | as above | |
| newLocation | Boolean | success from a country not seen before for this username |

Indexes: `(createdAt desc)`, `(username, createdAt desc)`, `(outcome, createdAt desc)`.

## AdminAreaVisit
| Field | Type | Notes |
|---|---|---|
| id | String (cuid) | |
| sessionId | String | |
| username | String | |
| role | String | for master filtering |
| area | String | one of the tab ids |
| createdAt | DateTime | |

Indexes: `(createdAt desc)`, `(sessionId, createdAt)`, `(area, createdAt)`.

## Rules
- Rows are append-only; the interface offers no edit or delete (FR-016).
- Rows older than 12 months are pruned.
- No relations to `AdminUser`, so deleting an account keeps its history.

## HealthProblem
| Field | Type | Notes |
|---|---|---|
| id | String (cuid) | |
| key | String (unique) | hash of kind + place + error name |
| kind | String | `reservation_failed`, `server_error`, `notification_failed`, `admin_client_error`, `admin_api_error` |
| severity | String | `urgent` or `normal` |
| place | String | route path with ids masked, or channel name |
| message | String | redacted, max 200 |
| count | Int | total occurrences |
| firstSeenAt, lastSeenAt | DateTime | |
| lastAlertAt | DateTime? | drives the 15-minute grouping |
| lastUsername | String? | last signed-in username affected (max 100), shown in the alert; not part of `key` |
| status | String | `open` or `resolved`; a new occurrence reopens |
| resolvedAt | DateTime? | |

Indexes: `(status, lastSeenAt desc)`. Pruned after 12 months with the rest. The only table the interface may update (resolve).
