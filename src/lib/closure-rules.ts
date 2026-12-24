// Feature 020: rules for whole-day closures. Pure (no database), so pages, the back office and the bot share them.
// Dates are `YYYY-MM-DD` strings in Lisbon time, which compare correctly as text.

export const CLOSURE_REASONS = [
  "christmas",
  "easter",
  "summer",
  "public_holiday",
  "private_event",
  "sudden",
  "other",
] as const;

export type ClosureReason = (typeof CLOSURE_REASONS)[number];

/** English names, used by the back office and staff messages (guest texts are in messages/*.json). */
export const REASON_LABELS: Record<ClosureReason, string> = {
  christmas: "Christmas and New Year",
  easter: "Easter",
  summer: "Summer holidays",
  public_holiday: "Public holiday",
  private_event: "Private event",
  sudden: "Sudden closure",
  other: "Other",
};

export type PublicClosure = { startDate: string; endDate: string; reason: ClosureReason };

export type ClosureRecord = PublicClosure & {
  id: string;
  noticeDays: number;
  note?: string;
  createdBy: string;
};

/** A closure as public pages get it: what a notice needs, without the note or who made it. */
export type PageClosure = PublicClosure & { id: string; noticeDays: number };

export type ClosureInput = {
  startDate: string;
  endDate: string;
  reason: ClosureReason;
  noticeDays: number;
  note?: string;
};

export const DEFAULT_NOTICE_DAYS = 14;
export const MAX_NOTICE_DAYS = 90;
export const MAX_NOTE_LENGTH = 500;
export const MAX_CLOSURE_DAYS = 366;

const DAY_MS = 86_400_000;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const toUtc = (iso: string): number => Date.parse(`${iso}T12:00:00Z`);

export const addDays = (iso: string, days: number): string =>
  new Date(toUtc(iso) + days * DAY_MS).toISOString().slice(0, 10);

export const weekdayOf = (iso: string): number => new Date(toUtc(iso)).getUTCDay();

export const isRealDate = (value: string): boolean =>
  datePattern.test(value) && !Number.isNaN(toUtc(value)) && addDays(value, 0) === value;

export const lisbonToday = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

export const isClosureReason = (value: unknown): value is ClosureReason =>
  typeof value === "string" && (CLOSURE_REASONS as readonly string[]).includes(value);

export type ValidationResult = { ok: true; value: ClosureInput } | { ok: false; error: string };

export function validateClosure(raw: unknown, today: string): ValidationResult {
  const data = (raw ?? {}) as Record<string, unknown>;
  const fail = (error: string): ValidationResult => ({ ok: false, error });

  const startDate = typeof data.startDate === "string" ? data.startDate.trim() : "";
  const endDate = typeof data.endDate === "string" ? data.endDate.trim() : "";
  if (!isRealDate(startDate) || !isRealDate(endDate)) return fail("Choose the first and last day.");
  if (endDate < startDate) return fail("The last day cannot be before the first day.");
  if (endDate < today) return fail("The closure cannot end in the past.");
  if (endDate > addDays(startDate, MAX_CLOSURE_DAYS - 1)) return fail("A closure can be at most a year long.");
  if (!isClosureReason(data.reason)) return fail("Choose a reason.");

  const noticeDays = data.noticeDays === undefined ? DEFAULT_NOTICE_DAYS : data.noticeDays;
  if (typeof noticeDays !== "number" || !Number.isInteger(noticeDays) || noticeDays < 0 || noticeDays > MAX_NOTICE_DAYS) {
    return fail(`Notice must be 0 to ${MAX_NOTICE_DAYS} days.`);
  }

  const note = typeof data.note === "string" ? data.note.trim() : "";
  if (note.length > MAX_NOTE_LENGTH) return fail(`The note can be at most ${MAX_NOTE_LENGTH} characters.`);

  return { ok: true, value: { startDate, endDate, reason: data.reason, noticeDays, note: note || undefined } };
}

export const overlaps = (
  a: { startDate: string; endDate: string },
  b: { startDate: string; endDate: string },
): boolean => a.startDate <= b.endDate && b.startDate <= a.endDate;

export const closureOn = <T extends { startDate: string; endDate: string }>(
  closures: readonly T[],
  date: string,
): T | undefined => closures.find((closure) => closure.startDate <= date && date <= closure.endDate);

export type ClosureState = "upcoming" | "announced" | "active" | "past";

export function closureState(
  closure: { startDate: string; endDate: string; noticeDays: number },
  today: string,
): ClosureState {
  if (today > closure.endDate) return "past";
  if (today >= closure.startDate) return "active";
  return today >= addDays(closure.startDate, -closure.noticeDays) ? "announced" : "upcoming";
}

/** Closures the public should be told about today: announced or running, soonest first. */
export const visibleClosures = <T extends PageClosure>(closures: readonly T[], today: string): T[] =>
  closures
    .filter((closure) => {
      const state = closureState(closure, today);
      return state === "announced" || state === "active";
    })
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

/** One notice per reason, so two Christmas ranges are announced together. */
export function groupNotices<T extends PageClosure>(
  closures: readonly T[],
  today: string,
): { reason: ClosureReason; ranges: T[] }[] {
  const groups: { reason: ClosureReason; ranges: T[] }[] = [];
  for (const closure of visibleClosures(closures, today)) {
    const group = groups.find((entry) => entry.reason === closure.reason);
    if (group) group.ranges.push(closure);
    else groups.push({ reason: closure.reason, ranges: [closure] });
  }
  return groups;
}

/** First day after `date` that is neither inside a closure nor a weekly closed day. */
export function nextOpenDay(
  date: string,
  closures: readonly { startDate: string; endDate: string }[],
  closedWeekdays: readonly number[],
): string | null {
  let candidate = date;
  for (let step = 0; step < 800; step += 1) {
    candidate = addDays(candidate, 1);
    if (!closureOn(closures, candidate) && !closedWeekdays.includes(weekdayOf(candidate))) return candidate;
  }
  return null;
}

const oneYearLater = (iso: string): string => {
  const [year, month, day] = iso.split("-");
  const next = `${Number(year) + 1}-${month}-${day}`;
  return isRealDate(next) ? next : `${Number(year) + 1}-02-28`;
};

/** A new, unsaved closure based on an old one, with both dates moved one year ahead. */
export const copyOneYearAhead = (closure: ClosureRecord): ClosureInput => ({
  startDate: oneYearLater(closure.startDate),
  endDate: oneYearLater(closure.endDate),
  reason: closure.reason,
  noticeDays: closure.noticeDays,
  note: closure.note,
});

/** Active bookings on closed days, today or later. Staff contact these guests; nothing is changed. */
export const affectedBookings = <T extends { date: string; time: string; status: string }>(
  reservations: readonly T[],
  startDate: string,
  endDate: string,
  today: string,
): T[] =>
  reservations
    .filter(
      (r) =>
        (r.status === "new" || r.status === "confirmed") &&
        r.date >= today &&
        r.date >= startDate &&
        r.date <= endDate,
    )
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

/**
 * What anyone on the internet may see: dates and reason, never notes or authors. Before a closure is
 * announced only its dates are given (the booking calendar needs them), not why.
 */
export const toPublicClosures = (closures: readonly PageClosure[], today: string): PublicClosure[] =>
  closures.map((closure) => ({
    startDate: closure.startDate,
    endDate: closure.endDate,
    reason: closureState(closure, today) === "upcoming" ? "other" : closure.reason,
  }));
