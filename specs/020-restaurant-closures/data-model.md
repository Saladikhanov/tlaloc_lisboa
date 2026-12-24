# Data model: Restaurant closures

One additive migration; no existing table changes.

## RestaurantClosure
| Field | Type | Rules |
|---|---|---|
| id | cuid | |
| startDate | `YYYY-MM-DD` | required |
| endDate | `YYYY-MM-DD` | >= startDate; at most 366 days long |
| reason | enum `ClosureReason`: `christmas`, `easter`, `summer`, `public_holiday`, `private_event`, `sudden`, `other` | required |
| noticeDays | int, default 14 | 0 to 90 |
| note | string? | max 500; internal only |
| createdBy | string | admin username, or `telegram:<name> (<id>)` |
| createdAt, updatedAt | datetime | |

Index: `(endDate, startDate)`. No two rows may overlap (FR-005).
A new or edited closure may not end before today; past rows are read-only apart from delete and copy.

## TelegramPendingAction
| Field | Type | Rules |
|---|---|---|
| id | cuid | carried in the button |
| action | `close` or `open` | |
| date | `YYYY-MM-DD` | the day picked |
| telegramUserId | string | only this user may confirm |
| expiresAt | datetime | created + 5 minutes |
| usedAt | datetime? | set once, on Confirm or Cancel |

Rows older than a day are deleted when a new one is created.

## Derived states (Lisbon date)
- **announced**: today >= startDate − noticeDays and today < startDate
- **active**: startDate <= today <= endDate
- **past**: today > endDate
- **next open day**: first day after the closure that is not inside a closure and not a closed weekday.
- **notice grouping** (FR-013): announced or active closures with the same reason form one notice.
