// Billing periods for message usage (feature 009). Pure: no database. A period starts at
// Europe/Lisbon midnight on the billing day and ends at Lisbon midnight on the same day of the
// next month. Its id is its start date (YYYY-MM-DD).
const TIME_ZONE = "Europe/Lisbon";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const MIN_BILLING_DAY = 1;
export const MAX_BILLING_DAY = 28;

export type UsagePeriod = {
  id: string;
  label: string;
  start: Date;
  end: Date;
};

type Ymd = { year: number; month: number; day: number };

const partsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

const lisbonParts = (at: Date) => {
  const map: Record<string, number> = {};
  for (const part of partsFormatter.formatToParts(at)) {
    if (part.type !== "literal") {
      map[part.type] = Number(part.value);
    }
  }
  return map;
};

export const lisbonYmd = (at: Date): Ymd => {
  const p = lisbonParts(at);
  return { year: p.year, month: p.month, day: p.day };
};

// Lisbon offset from UTC in minutes at an instant (0 in winter, 60 in summer).
const offsetMinutes = (at: Date): number => {
  const p = lisbonParts(at);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60000);
};

// The UTC instant of Lisbon midnight at the start of a calendar day.
const lisbonMidnight = ({ year, month, day }: Ymd): Date => {
  const guess = Date.UTC(year, month - 1, day);
  const first = guess - offsetMinutes(new Date(guess)) * 60000;
  const second = guess - offsetMinutes(new Date(first)) * 60000;
  return new Date(second);
};

// Calendar arithmetic on year/month (month 1-12).
const addMonths = (year: number, month: number, delta: number): { year: number; month: number } => {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
};

const pad = (n: number) => String(n).padStart(2, "0");

const idOf = ({ year, month, day }: Ymd) => `${year}-${pad(month)}-${pad(day)}`;

const buildPeriod = (year: number, month: number, billingDay: number): UsagePeriod => {
  const next = addMonths(year, month, 1);
  const start = lisbonMidnight({ year, month, day: billingDay });
  const end = lisbonMidnight({ year: next.year, month: next.month, day: billingDay });

  // The last day of the period is the day before the next start (billing day 1 ends on the
  // last day of the month).
  const lastDay = new Date(Date.UTC(next.year, next.month - 1, billingDay) - 86400000);
  const startLabel = `${billingDay} ${MONTHS[month - 1]}`;
  const endLabel = `${lastDay.getUTCDate()} ${MONTHS[lastDay.getUTCMonth()]} ${lastDay.getUTCFullYear()}`;
  const label =
    lastDay.getUTCFullYear() === year ? `${startLabel} - ${endLabel}` : `${startLabel} ${year} - ${endLabel}`;

  return { id: idOf({ year, month, day: billingDay }), label, start, end };
};

export const isValidBillingDay = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= MIN_BILLING_DAY &&
  value <= MAX_BILLING_DAY;

// The period that contains a moment.
export const periodContaining = (billingDay: number, at: Date): UsagePeriod => {
  const { year, month, day } = lisbonYmd(at);
  if (day >= billingDay) {
    return buildPeriod(year, month, billingDay);
  }
  const prev = addMonths(year, month, -1);
  return buildPeriod(prev.year, prev.month, billingDay);
};

// The period with the given id (its start date), or null when the id is not a period start for
// this billing day.
export const periodFromId = (billingDay: number, id: string): UsagePeriod | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(id);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day !== billingDay) {
    return null;
  }
  return buildPeriod(year, month, billingDay);
};

// Periods from the one containing `firstAt` (or the current one when there is no data) up to the
// one containing `now`, newest first.
export const listPeriods = (billingDay: number, firstAt: Date | null, now: Date): UsagePeriod[] => {
  const current = periodContaining(billingDay, now);
  const first = firstAt && firstAt < now ? periodContaining(billingDay, firstAt) : current;
  const list: UsagePeriod[] = [];
  let cursor = current;
  // Bounded loop: never more than 120 periods.
  for (let i = 0; i < 120; i += 1) {
    list.push(cursor);
    if (cursor.id <= first.id) {
      break;
    }
    const [y, m] = cursor.id.split("-").map(Number);
    const prev = addMonths(y, m, -1);
    cursor = buildPeriod(prev.year, prev.month, billingDay);
  }
  return list;
};

// The period that starts `n` periods after the period starting at `startId` (n may be 0).
export const periodAfter = (billingDay: number, startId: string, n: number): UsagePeriod | null => {
  const start = periodFromId(billingDay, startId);
  if (!start || !Number.isInteger(n) || n < 0) {
    return null;
  }
  const [y, m] = startId.split("-").map(Number);
  const target = addMonths(y, m, n);
  return buildPeriod(target.year, target.month, billingDay);
};
