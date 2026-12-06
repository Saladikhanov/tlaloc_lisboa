// Message usage and pricing (feature 009). One row per message actually sent, with the price in
// force at that moment, so a later price change never alters earlier messages. Money is kept in
// integers: prices in ten-thousandths of a euro ("E4"), the base fee in cents. No guest data is
// stored here.
import { prisma } from "@/lib/prisma";
import {
  isValidBillingDay,
  listPeriods,
  periodContaining,
  periodAfter,
  periodFromId,
  type UsagePeriod,
} from "@/lib/message-usage-period";
import { emailSenderConfigured, telegramStatus } from "@/lib/notification-status";

export type UsageChannel = "email" | "telegram" | "whatsapp";
export type UsageKind = "guest_request" | "guest_confirmed" | "staff_alert" | "test";

export const USAGE_CHANNELS: UsageChannel[] = ["email", "telegram", "whatsapp"];
export const USAGE_KINDS: UsageKind[] = ["guest_request", "guest_confirmed", "staff_alert", "test"];

const MAX_PRICE_E4 = 10 * 10_000; // 10.0000 EUR per message
const MAX_FREE_EMAILS = 1_000_000;
const MAX_SETUP_PRICE_CENTS = 10_000_000;
const MAX_BASE_FEE_CENTS = 10_000 * 100; // 10 000.00 EUR

export type BaseFeeItem = {
  label: string;
  amountCents: number;
  per: "month" | "year";
  description: string; // short, plain-words explanation of what it is for
};

export const MAX_BASE_FEE_ITEMS = 8;

// Shown until the developer edits the list.
export const DEFAULT_BASE_FEE_ITEMS: BaseFeeItem[] = [
  {
    label: "Vercel Pro",
    amountCents: 2200,
    per: "month",
    description: "Keeps the website and the back office online, fast and secure.",
  },
  {
    label: "Supabase Pro",
    amountCents: 2500,
    per: "month",
    description: "The database that stores reservations, the menu and settings, with backups.",
  },
  {
    label: "Domain",
    amountCents: 3500,
    per: "year",
    description: "The website address (tlaloc-restaurant.pt), renewed every year.",
  },
  {
    label: "Resend email",
    amountCents: 0,
    per: "month",
    description: "Sends the reservation emails to guests and staff. The free plan covers up to 3,000 emails a month.",
  },
];

export const SETUP_LABEL = "Platform setup";
export const SETUP_DESCRIPTION =
  "Paying off the one-off cost of building the website, menu, reservations and back office.";
export const REMAINDER_LABEL = "Maintenance, updates and support";
export const REMAINDER_DESCRIPTION =
  "Fixes, updates and help whenever something needs attention.";

export type Pricing = {
  baseFeeCents: number;
  nextBaseFeeCents: number | null; // scheduled fee, used from nextBaseFeeFrom
  nextBaseFeeFrom: string | null; // period start date
  setupPriceCents: number | null;
  setupMonthlyCents: number | null;
  setupFrom: string | null; // period start date
  emailFreeAllowance: number; // emails per billing period that are not charged
  emailStartCount: number | null; // emails already sent before tracking
  emailStartPeriod: string | null; // the period the starting count belongs to
  documentIssuer: string | null; // optional name printed on the monthly summary
  documentFooter: string | null; // optional note printed at the bottom of it
  billingDay: number;
  chargeMessages: boolean;
  billingStart: string | null; // period start date, or null
  baseFeeItems: BaseFeeItem[];
  prices: Record<UsageChannel, number>; // E4
};

export class MessagePricingError extends Error {}

// The base fee that applies to a billing period: the scheduled fee from its start date on,
// the current fee before that. Period ids are start dates, so a text comparison is enough.
export const baseFeeForPeriod = (pricing: Pricing, periodId: string): number =>
  pricing.nextBaseFeeCents !== null && pricing.nextBaseFeeFrom !== null && periodId >= pricing.nextBaseFeeFrom
    ? pricing.nextBaseFeeCents
    : pricing.baseFeeCents;

const DEFAULT_PRICING: Pricing = {
  baseFeeCents: 10_000,
  nextBaseFeeCents: null,
  nextBaseFeeFrom: null,
  setupPriceCents: null,
  setupMonthlyCents: null,
  setupFrom: null,
  emailFreeAllowance: 3000,
  emailStartCount: null,
  emailStartPeriod: null,
  documentIssuer: null,
  documentFooter: null,
  billingDay: 22,
  chargeMessages: true,
  billingStart: null,
  baseFeeItems: DEFAULT_BASE_FEE_ITEMS,
  prices: { email: 0, telegram: 0, whatsapp: 0 },
};

// ---------- money helpers (exact integer math) ----------

const fixed = (scaled: number, decimals: number): string => {
  const factor = 10 ** decimals;
  const whole = Math.floor(scaled / factor);
  const frac = String(scaled % factor).padStart(decimals, "0");
  return `${whole}.${frac}`;
};

export const e4ToEuros = (e4: number): string => fixed(e4, 4);
export const centsToEuros = (cents: number): string => fixed(cents, 2);

// "0.0100", "0,01", 0.01 -> scaled integer; null when not a plain non-negative number with at
// most `decimals` decimals.
const parseScaled = (value: unknown, decimals: number): number | null => {
  const text = typeof value === "number" ? String(value) : typeof value === "string" ? value : "";
  const trimmed = text.trim().replace(",", ".");
  const match = /^(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) {
    return null;
  }
  const fraction = match[2] ?? "";
  if (fraction.length > decimals) {
    return null;
  }
  return Number(match[1]) * 10 ** decimals + Number(fraction.padEnd(decimals, "0") || "0");
};

// ---------- pricing ----------

// Reads the saved list; anything unreadable falls back to the defaults.
const readBaseFeeItems = (value: unknown): BaseFeeItem[] => {
  if (!Array.isArray(value)) {
    return DEFAULT_BASE_FEE_ITEMS;
  }
  const items: BaseFeeItem[] = [];
  for (const raw of value) {
    const item = raw as Partial<BaseFeeItem> | null;
    if (
      item &&
      typeof item.label === "string" &&
      Number.isInteger(item.amountCents) &&
      (item.per === "month" || item.per === "year")
    ) {
      items.push({
        label: item.label,
        amountCents: item.amountCents as number,
        per: item.per,
        description: typeof item.description === "string" ? item.description : "",
      });
    }
  }
  return items;
};

export const getPricing = async (): Promise<Pricing> => {
  if (!prisma) {
    return DEFAULT_PRICING;
  }
  const row = await prisma.messagePricing.findUnique({ where: { id: "default" } });
  if (!row) {
    return DEFAULT_PRICING;
  }
  return {
    baseFeeCents: row.baseFeeCents,
    nextBaseFeeCents: row.nextBaseFeeCents,
    nextBaseFeeFrom: row.nextBaseFeeFrom,
    setupPriceCents: row.setupPriceCents,
    setupMonthlyCents: row.setupMonthlyCents,
    setupFrom: row.setupFrom,
    emailFreeAllowance: row.emailFreeAllowance,
    emailStartCount: row.emailStartCount,
    emailStartPeriod: row.emailStartPeriod,
    documentIssuer: row.documentIssuer,
    documentFooter: row.documentFooter,
    billingDay: isValidBillingDay(row.billingDay) ? row.billingDay : DEFAULT_PRICING.billingDay,
    chargeMessages: row.chargeMessages,
    billingStart: row.billingStart,
    baseFeeItems: readBaseFeeItems(row.baseFeeItems),
    prices: {
      email: row.emailPriceE4,
      telegram: row.telegramPriceE4,
      whatsapp: row.whatsappPriceE4,
    },
  };
};

export const pricingToView = (pricing: Pricing) => ({
  baseFee: centsToEuros(pricing.baseFeeCents),
  nextBaseFee: pricing.nextBaseFeeCents === null ? null : centsToEuros(pricing.nextBaseFeeCents),
  nextBaseFeeFrom: pricing.nextBaseFeeFrom,
  setupPrice: pricing.setupPriceCents === null ? null : centsToEuros(pricing.setupPriceCents),
  setupMonthly: pricing.setupMonthlyCents === null ? null : centsToEuros(pricing.setupMonthlyCents),
  setupFrom: pricing.setupFrom,
  emailFreeAllowance: pricing.emailFreeAllowance,
  emailStartCount: pricing.emailStartCount,
  emailStartPeriod: pricing.emailStartPeriod,
  documentIssuer: pricing.documentIssuer,
  documentFooter: pricing.documentFooter,
  billingDay: pricing.billingDay,
  chargeMessages: pricing.chargeMessages,
  billingStart: pricing.billingStart,
  baseFeeItems: pricing.baseFeeItems.map((item) => ({
    label: item.label,
    amount: centsToEuros(item.amountCents),
    per: item.per,
    description: item.description,
  })),
  email: e4ToEuros(pricing.prices.email),
  telegram: e4ToEuros(pricing.prices.telegram),
  whatsapp: e4ToEuros(pricing.prices.whatsapp),
});

export type SavePricingInput = {
  baseFee?: unknown;
  nextBaseFee?: unknown;
  nextBaseFeeFrom?: unknown;
  setupPrice?: unknown;
  setupMonthly?: unknown;
  setupFrom?: unknown;
  emailFreeAllowance?: unknown;
  emailStartCount?: unknown;
  emailStartPeriod?: unknown;
  documentIssuer?: unknown;
  documentFooter?: unknown;
  billingDay?: unknown;
  chargeMessages?: unknown;
  billingStart?: unknown;
  baseFeeItems?: unknown;
  email?: unknown;
  telegram?: unknown;
  whatsapp?: unknown;
};

// Validates everything first; nothing is saved when any value is wrong.
export const savePricing = async (input: SavePricingInput): Promise<Pricing> => {
  if (!prisma) {
    throw new MessagePricingError("Database is not configured.");
  }

  const baseFeeCents = parseScaled(input.baseFee, 2);
  if (baseFeeCents === null || baseFeeCents > MAX_BASE_FEE_CENTS) {
    throw new MessagePricingError("Base fee must be an amount from 0 to 10000.00 EUR (up to 2 decimals).");
  }

  const billingDay = typeof input.billingDay === "string" ? Number(input.billingDay) : input.billingDay;
  if (!isValidBillingDay(billingDay)) {
    throw new MessagePricingError("Billing day must be a whole number from 1 to 28.");
  }

  const hasText = (value: unknown) =>
    value !== undefined && value !== null && !(typeof value === "string" && !value.trim());
  let nextBaseFeeCents: number | null = null;
  let nextBaseFeeFrom: string | null = null;
  if (hasText(input.nextBaseFee) || hasText(input.nextBaseFeeFrom)) {
    if (!hasText(input.nextBaseFee) || !hasText(input.nextBaseFeeFrom)) {
      throw new MessagePricingError("Set both the new base fee and the date it applies from, or leave both empty.");
    }
    nextBaseFeeCents = parseScaled(input.nextBaseFee, 2);
    if (nextBaseFeeCents === null || nextBaseFeeCents > MAX_BASE_FEE_CENTS) {
      throw new MessagePricingError("New base fee must be an amount from 0 to 10000.00 EUR (up to 2 decimals).");
    }
    const fromPeriod =
      typeof input.nextBaseFeeFrom === "string" ? periodFromId(billingDay, input.nextBaseFeeFrom.trim()) : null;
    if (!fromPeriod) {
      throw new MessagePricingError(
        `The new fee must apply from a period start date, which is day ${billingDay} of a month.`,
      );
    }
    const current = await getPricing();
    const unchanged =
      current.nextBaseFeeFrom === fromPeriod.id &&
      current.nextBaseFeeCents === nextBaseFeeCents &&
      current.billingDay === billingDay;
    if (!unchanged && fromPeriod.start <= periodContaining(billingDay, new Date()).start) {
      throw new MessagePricingError("The new fee must apply from a period that has not started yet.");
    }
    nextBaseFeeFrom = fromPeriod.id;
  }

  let setupPriceCents: number | null = null;
  let setupMonthlyCents: number | null = null;
  let setupFrom: string | null = null;
  const setupGiven = [input.setupPrice, input.setupMonthly, input.setupFrom].map(hasText);
  if (setupGiven.some(Boolean)) {
    if (!setupGiven.every(Boolean)) {
      throw new MessagePricingError("Set the setup price, the monthly part and the start period, or leave all empty.");
    }
    setupPriceCents = parseScaled(input.setupPrice, 2);
    if (setupPriceCents === null || setupPriceCents < 1 || setupPriceCents > MAX_SETUP_PRICE_CENTS) {
      throw new MessagePricingError("Setup price must be an amount from 0.01 to 100000.00 EUR (up to 2 decimals).");
    }
    setupMonthlyCents = parseScaled(input.setupMonthly, 2);
    if (setupMonthlyCents === null || setupMonthlyCents < 1 || setupMonthlyCents > MAX_BASE_FEE_CENTS) {
      throw new MessagePricingError("Monthly part must be an amount from 0.01 to 10000.00 EUR (up to 2 decimals).");
    }
    if (setupMonthlyCents > setupPriceCents) {
      throw new MessagePricingError("The monthly part cannot be more than the setup price.");
    }
    const setupPeriod =
      typeof input.setupFrom === "string" ? periodFromId(billingDay, input.setupFrom.trim()) : null;
    if (!setupPeriod) {
      throw new MessagePricingError(
        `Setup counts from a period start date, which is day ${billingDay} of a month.`,
      );
    }
    setupFrom = setupPeriod.id;
  }

  let emailFreeAllowance: number;
  if (input.emailFreeAllowance === undefined || input.emailFreeAllowance === null || input.emailFreeAllowance === "") {
    emailFreeAllowance = (await getPricing()).emailFreeAllowance;
  } else {
    const raw = typeof input.emailFreeAllowance === "string" ? Number(input.emailFreeAllowance) : input.emailFreeAllowance;
    if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 0 || raw > MAX_FREE_EMAILS) {
      throw new MessagePricingError("Free emails per period must be a whole number from 0 to 1000000.");
    }
    emailFreeAllowance = raw;
  }

  let emailStartCount: number | null = null;
  let emailStartPeriod: string | null = null;
  if (hasText(input.emailStartCount) || hasText(input.emailStartPeriod)) {
    if (!hasText(input.emailStartCount) || !hasText(input.emailStartPeriod)) {
      throw new MessagePricingError("Set both the starting email count and its period, or leave both empty.");
    }
    const rawCount = typeof input.emailStartCount === "string" ? Number(input.emailStartCount) : input.emailStartCount;
    if (typeof rawCount !== "number" || !Number.isInteger(rawCount) || rawCount < 0 || rawCount > MAX_FREE_EMAILS) {
      throw new MessagePricingError("The starting email count must be a whole number from 0 to 1000000.");
    }
    const startPeriod =
      typeof input.emailStartPeriod === "string" ? periodFromId(billingDay, input.emailStartPeriod.trim()) : null;
    if (!startPeriod) {
      throw new MessagePricingError(
        `The starting count belongs to a period start date, which is day ${billingDay} of a month.`,
      );
    }
    emailStartCount = rawCount;
    emailStartPeriod = startPeriod.id;
  }

  // Optional texts for the printed monthly summary. Omitted = unchanged, empty = cleared.
  const currentTexts = await getPricing();
  const optionalText = (value: unknown, current: string | null, max: number, name: string): string | null => {
    if (value === undefined) {
      return current;
    }
    if (value === null) {
      return null;
    }
    if (typeof value !== "string") {
      throw new MessagePricingError(`${name} must be text.`);
    }
    const text = value.trim();
    if (text.length > max) {
      throw new MessagePricingError(`${name} can be at most ${max} characters.`);
    }
    return text || null;
  };
  const documentIssuer = optionalText(input.documentIssuer, currentTexts.documentIssuer, 80, "The name on the printout");
  const documentFooter = optionalText(input.documentFooter, currentTexts.documentFooter, 200, "The footer note");

  const chargeMessages = input.chargeMessages === undefined ? true : input.chargeMessages;
  if (typeof chargeMessages !== "boolean") {
    throw new MessagePricingError("Add message costs to the total must be on or off.");
  }

  let billingStart: string | null = null;
  if (typeof input.billingStart === "string" && input.billingStart.trim()) {
    const startPeriod = periodFromId(billingDay, input.billingStart.trim());
    if (!startPeriod) {
      throw new MessagePricingError(
        `Billing began must be a period start date, which is day ${billingDay} of a month.`,
      );
    }
    if (startPeriod.start > new Date()) {
      throw new MessagePricingError("Billing began cannot be in the future.");
    }
    billingStart = startPeriod.id;
  } else if (input.billingStart !== undefined && input.billingStart !== null && input.billingStart !== "") {
    throw new MessagePricingError("Billing began must be a date or empty.");
  }

  let baseFeeItems: BaseFeeItem[] | undefined;
  if (input.baseFeeItems !== undefined) {
    if (!Array.isArray(input.baseFeeItems) || input.baseFeeItems.length > MAX_BASE_FEE_ITEMS) {
      throw new MessagePricingError(`Use at most ${MAX_BASE_FEE_ITEMS} lines for what the base fee covers.`);
    }
    baseFeeItems = input.baseFeeItems.map((raw, index) => {
      const item = (raw ?? {}) as Record<string, unknown>;
      const label = typeof item.label === "string" ? item.label.trim() : "";
      const description = typeof item.description === "string" ? item.description.trim() : "";
      const amountCents = parseScaled(item.amount, 2);
      const where = `Line ${index + 1} of what the base fee covers`;
      if (!label || label.length > 60) {
        throw new MessagePricingError(`${where}: the name must be 1 to 60 characters.`);
      }
      if (description.length > 140) {
        throw new MessagePricingError(`${where}: the explanation can be at most 140 characters.`);
      }
      if (amountCents === null || amountCents > MAX_BASE_FEE_CENTS) {
        throw new MessagePricingError(`${where}: the amount must be from 0 to 10000.00 EUR.`);
      }
      if (item.per !== "month" && item.per !== "year") {
        throw new MessagePricingError(`${where}: choose per month or per year.`);
      }
      return { label, amountCents, per: item.per, description };
    });
  }

  const prices = {} as Record<UsageChannel, number>;
  for (const channel of USAGE_CHANNELS) {
    const scaled = parseScaled(input[channel], 4);
    if (scaled === null || scaled > MAX_PRICE_E4) {
      throw new MessagePricingError(
        `The ${channel} price must be an amount from 0 to 10.0000 EUR (up to 4 decimals).`,
      );
    }
    prices[channel] = scaled;
  }

  const data = {
    baseFeeCents,
    nextBaseFeeCents,
    nextBaseFeeFrom,
    setupPriceCents,
    setupMonthlyCents,
    setupFrom,
    emailFreeAllowance,
    emailStartCount,
    emailStartPeriod,
    documentIssuer,
    documentFooter,
    billingDay,
    chargeMessages,
    billingStart,
    emailPriceE4: prices.email,
    telegramPriceE4: prices.telegram,
    whatsappPriceE4: prices.whatsapp,
    ...(baseFeeItems ? { baseFeeItems } : {}),
  };
  await prisma.messagePricing.upsert({
    where: { id: "default" },
    create: { id: "default", ...data },
    update: data,
  });

  return getPricing();
};

// ---------- recording ----------

// Best effort: never throws, never delays the caller beyond one small insert. Logs only the
// channel and a short reason, never addresses or message text. Tests are stored at price 0 so
// they can never be billed.
export const recordMessageUsage = async (entry: {
  channel: UsageChannel;
  kind: UsageKind;
  recipients?: number;
}): Promise<void> => {
  try {
    if (!prisma) {
      return;
    }
    const recipients = Math.max(1, Math.floor(entry.recipients ?? 1));
    const unitPriceE4 = entry.kind === "test" ? 0 : (await getPricing()).prices[entry.channel];
    await prisma.messageUsage.create({
      data: { channel: entry.channel, kind: entry.kind, recipients, unitPriceE4 },
    });
  } catch (error) {
    const reason = (error instanceof Error ? error.message : "unknown error").slice(0, 120);
    console.warn(`[usage] could not record ${entry.channel} message: ${reason}`);
  }
};

// Developer-only (the route enforces it): deletes every usage record so the owner starts clean
// after testing. Prices, billing day and accounts are not touched. Not reversible.
export const resetMessageUsage = async (): Promise<number> => {
  if (!prisma) {
    throw new Error("Database is not configured.");
  }
  const result = await prisma.messageUsage.deleteMany({});
  return result.count;
};

// ---------- period summary ----------

const channelConfigured = (channel: UsageChannel): boolean => {
  if (channel === "email") {
    return emailSenderConfigured();
  }
  if (channel === "telegram") {
    return telegramStatus().configured;
  }
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_WHATSAPP_FROM?.trim() &&
      process.env.WHATSAPP_NOTIFY_TO?.trim(),
  );
};

export class UnknownPeriodError extends Error {}
export class InvoiceError extends Error {}

export type ChannelSummary = {
  channel: UsageChannel;
  configured: boolean;
  kinds: Record<Exclude<UsageKind, "test">, number>;
  billable: number;
  tests: number;
  free: number; // messages not charged in the period (email allowance)
  before: number; // emails sent before tracking that count as used in this period
  unitPrices: string[];
  cost: string;
};

export type PeriodStatus = "open" | "unpaid" | "paid";

const upcomingFeeView = (pricing: Pricing) => {
  const from = pricing.nextBaseFeeFrom as string;
  return {
    from,
    fromLabel: formatDay(from),
    baseFee: centsToEuros(pricing.nextBaseFeeCents as number),
  };
};

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const formatDay = (id: string) => {
  const [year, month, day] = id.split("-").map(Number);
  return `${day} ${SHORT_MONTHS[month - 1]} ${year}`;
};

export type SetupBalance = {
  price: string;
  monthly: string;
  from: string;
  fromLabel: string;
  periodsCounted: number;
  paid: string;
  remaining: string;
  percent: number;
  paidOffBy: string;
  paidOffByLabel: string;
  done: boolean;
};

// Each period from the start date that is marked paid takes the monthly part off the balance
// (never below zero). A running or unpaid period does not count. "Paid off by" assumes the
// remaining periods are paid on time and moves one period later for each finished unpaid one.
// Derived on read, nothing is stored per month.
const setupBalanceOf = (pricing: Pricing, now: Date, paidPeriodIds: Set<string>): SetupBalance | null => {
  const { setupPriceCents: price, setupMonthlyCents: monthly, setupFrom: from } = pricing;
  if (price === null || monthly === null || from === null) {
    return null;
  }
  const needed = Math.ceil(price / monthly);
  let counted = 0;
  let unpaidFinished = 0;
  for (let index = 0; index < needed + 120 && counted < needed; index += 1) {
    const period = periodAfter(pricing.billingDay, from, index);
    if (!period || period.end > now) {
      break;
    }
    if (paidPeriodIds.has(period.id)) {
      counted += 1;
    } else {
      unpaidFinished += 1;
    }
  }
  const paidCents = Math.min(price, counted * monthly);
  const paidOff = periodAfter(pricing.billingDay, from, needed + unpaidFinished);
  const paidOffBy = paidOff?.id ?? from;
  return {
    price: centsToEuros(price),
    monthly: centsToEuros(monthly),
    from,
    fromLabel: formatDay(from),
    periodsCounted: counted,
    paid: centsToEuros(paidCents),
    remaining: centsToEuros(price - paidCents),
    percent: Math.round((paidCents / price) * 100),
    paidOffBy,
    paidOffByLabel: formatDay(paidOffBy),
    done: paidCents >= price,
  };
};

export type PeriodSummary = {
  period: { id: string; label: string };
  periods: { id: string; label: string; status: PeriodStatus }[];
  firstRecordedAt: string | null;
  totalRecords: number;
  pricing: ReturnType<typeof pricingToView>;
  baseFee: string; // the fee that applies to this period
  upcomingFee: { from: string; fromLabel: string; baseFee: string } | null;
  setup: SetupBalance | null;
  extraCharges: { id: string; label: string; amount: string; note: string | null }[];
  extraTotal: string;
  channels: ChannelSummary[];
  charged: boolean;
  messagesCost: string;
  total: string;
  invoice: { status: PeriodStatus; amount: string; paidAt?: string; note?: string };
  baseFeeBreakdown: {
    items: { label: string; description: string; amount: string; per: "month" | "year"; monthly: string }[];
    covered: string;
    remainder: string | null;
    remainderLabel: string;
    remainderDescription: string;
  };
  outstanding: { total: string; periods: { id: string; label: string; total: string }[] };
};

type BillableRow = { sentAt: Date; channel: string; recipients: number; unitPriceE4: number };

// The email allowance left for the platform's own count in a period: the starting count (emails
// sent before tracking) is used up in its period only.
const startCountFor = (pricing: Pricing, periodId: string): number =>
  pricing.emailStartPeriod === periodId ? (pricing.emailStartCount ?? 0) : 0;

const allowanceLeft = (pricing: Pricing, periodId: string): number =>
  Math.max(0, pricing.emailFreeAllowance - startCountFor(pricing, periodId));

// Cost in E4 of one channel in one period, from rows in send order. The first `allowance`
// recipients (email only) cost nothing; everything after is charged at the price stored with it.
const channelCost = (
  rows: BillableRow[],
  period: UsagePeriod,
  channel: UsageChannel,
  allowance: number,
): { costE4: number; free: number } => {
  let skip = channel === "email" ? allowance : 0;
  let costE4 = 0;
  let free = 0;
  for (const row of rows) {
    if (row.channel !== channel || row.sentAt < period.start || row.sentAt >= period.end) {
      continue;
    }
    const covered = Math.min(skip, row.recipients);
    skip -= covered;
    free += covered;
    costE4 += (row.recipients - covered) * row.unitPriceE4;
  }
  return { costE4, free };
};

// Cost of one period in cents: each channel line is rounded to cents, then summed (the same
// rule as the page, so figures always add up). Message costs are left out when charging is off.
const periodTotalCents = (
  rows: BillableRow[],
  period: UsagePeriod,
  pricing: Pricing,
  extraCents = 0,
): number => {
  let messagesCents = 0;
  for (const channel of USAGE_CHANNELS) {
    messagesCents += Math.round(channelCost(rows, period, channel, allowanceLeft(pricing, period.id)).costE4 / 100);
  }
  return baseFeeForPeriod(pricing, period.id) + (pricing.chargeMessages ? messagesCents : 0) + extraCents;
};

// The earliest period shown: the first recorded message or the billing start, whichever is older.
const earliestPeriodDate = (pricing: Pricing, firstAt: Date | null): Date | null => {
  const startPeriod = pricing.billingStart ? periodFromId(pricing.billingDay, pricing.billingStart) : null;
  const candidates = [firstAt, startPeriod?.start ?? null].filter((d): d is Date => d !== null);
  return candidates.length ? new Date(Math.min(...candidates.map((d) => d.getTime()))) : null;
};

export const getPeriodSummary = async (periodId?: string): Promise<PeriodSummary> => {
  if (!prisma) {
    throw new Error("Database is not configured.");
  }

  const pricing = await getPricing();
  const now = new Date();

  let period: UsagePeriod;
  if (periodId) {
    const found = periodFromId(pricing.billingDay, periodId);
    if (!found) {
      throw new UnknownPeriodError("Unknown period");
    }
    period = found;
  } else {
    period = periodContaining(pricing.billingDay, now);
  }

  const [first, totalRecords, groups, invoices, extras] = await Promise.all([
    prisma.messageUsage.findFirst({ orderBy: { sentAt: "asc" }, select: { sentAt: true } }),
    prisma.messageUsage.count(),
    prisma.messageUsage.groupBy({
      by: ["channel", "kind", "unitPriceE4"],
      where: { sentAt: { gte: period.start, lt: period.end } },
      _sum: { recipients: true },
    }),
    prisma.messageInvoice.findMany(),
    prisma.messageExtraCharge.findMany({ orderBy: { createdAt: "asc" } }),
  ]);

  const extraByPeriod = new Map<string, number>();
  for (const extra of extras) {
    extraByPeriod.set(extra.periodId, (extraByPeriod.get(extra.periodId) ?? 0) + extra.amountCents);
  }
  const periodExtras = extras.filter((extra) => extra.periodId === period.id);
  const extraCents = extraByPeriod.get(period.id) ?? 0;

  const periods = listPeriods(pricing.billingDay, earliestPeriodDate(pricing, first?.sentAt ?? null), now);
  const oldest = periods[periods.length - 1];
  const rows: BillableRow[] = oldest
    ? await prisma.messageUsage.findMany({
        where: { kind: { not: "test" }, sentAt: { gte: oldest.start } },
        orderBy: { sentAt: "asc" },
        select: { sentAt: true, channel: true, recipients: true, unitPriceE4: true },
      })
    : [];

  const invoiceByPeriod = new Map(invoices.map((invoice) => [invoice.periodId, invoice]));
  const statusOf = (p: UsagePeriod): PeriodStatus =>
    p.end > now ? "open" : invoiceByPeriod.has(p.id) ? "paid" : "unpaid";

  const channels: ChannelSummary[] = USAGE_CHANNELS.map((channel) => {
    const kinds = { guest_request: 0, guest_confirmed: 0, staff_alert: 0 };
    let tests = 0;
    const prices = new Set<number>();

    for (const group of groups) {
      if (group.channel !== channel) {
        continue;
      }
      const count = group._sum.recipients ?? 0;
      if (group.kind === "test") {
        tests += count;
        continue;
      }
      if (group.kind in kinds) {
        kinds[group.kind as keyof typeof kinds] += count;
      }
      prices.add(group.unitPriceE4);
    }

    const billable = kinds.guest_request + kinds.guest_confirmed + kinds.staff_alert;
    const { costE4, free } = channelCost(rows, period, channel, allowanceLeft(pricing, period.id));
    return {
      channel,
      configured: channelConfigured(channel),
      kinds,
      billable,
      tests,
      free,
      before: channel === "email" ? startCountFor(pricing, period.id) : 0,
      unitPrices: [...prices].sort((a, b) => a - b).map(e4ToEuros),
      // Each channel line is rounded to cents, and the total is the sum of the lines, so the
      // numbers on screen always add up.
      cost: centsToEuros(Math.round(costE4 / 100)),
    };
  });

  const messagesCents = channels.reduce((sum, channel) => sum + Math.round(Number(channel.cost) * 100), 0);
  const baseFeeCents = baseFeeForPeriod(pricing, period.id);
  const totalCents = baseFeeCents + (pricing.chargeMessages ? messagesCents : 0) + extraCents;

  const paid = invoiceByPeriod.get(period.id);
  const status = statusOf(period);
  const invoice: PeriodSummary["invoice"] = paid
    ? {
        status: "paid",
        amount: centsToEuros(paid.amountCents),
        paidAt: paid.paidAt.toISOString(),
        ...(paid.note ? { note: paid.note } : {}),
      }
    : { status, amount: centsToEuros(totalCents) };

  const owed = periods
    .filter((p) => statusOf(p) === "unpaid")
    .map((p) => ({ id: p.id, label: p.label, cents: periodTotalCents(rows, p, pricing, extraByPeriod.get(p.id) ?? 0) }))
    .filter((p) => p.cents > 0);

  // Each line is converted to a monthly amount and rounded to cents; the covered total is the sum
  // of the rounded lines, and the remainder is what is left of the base fee (never negative).
  const monthlyLines = pricing.baseFeeItems.map((item) => ({
    item,
    monthlyCents: item.per === "year" ? Math.round(item.amountCents / 12) : item.amountCents,
  }));
  // While the setup is being paid off, each period from its start carries a "Platform setup"
  // line: the monthly part, or only what is still left in the last period.
  if (pricing.setupPriceCents !== null && pricing.setupMonthlyCents !== null && pricing.setupFrom !== null) {
    const [fy, fm] = pricing.setupFrom.split("-").map(Number);
    const [py, pm] = period.id.split("-").map(Number);
    const index = py * 12 + pm - (fy * 12 + fm);
    const left = pricing.setupPriceCents - index * pricing.setupMonthlyCents;
    if (index >= 0 && left > 0) {
      const part = Math.min(pricing.setupMonthlyCents, left);
      monthlyLines.push({
        item: {
          label: SETUP_LABEL,
          amountCents: part,
          per: "month",
          description: SETUP_DESCRIPTION,
        },
        monthlyCents: part,
      });
    }
  }
  const coveredCents = monthlyLines.reduce((sum, line) => sum + line.monthlyCents, 0);
  const remainderCents = baseFeeCents - coveredCents;

  return {
    period: { id: period.id, label: period.label },
    periods: periods.map((p) => ({ id: p.id, label: p.label, status: statusOf(p) })),
    firstRecordedAt: first?.sentAt.toISOString() ?? null,
    totalRecords,
    pricing: pricingToView(pricing),
    baseFee: centsToEuros(baseFeeCents),
    upcomingFee:
      pricing.nextBaseFeeCents !== null && pricing.nextBaseFeeFrom !== null && pricing.nextBaseFeeFrom > period.id
        ? upcomingFeeView(pricing)
        : null,
    setup: setupBalanceOf(pricing, now, new Set(invoiceByPeriod.keys())),
    extraCharges: periodExtras.map((extra) => ({
      id: extra.id,
      label: extra.label,
      amount: centsToEuros(extra.amountCents),
      note: extra.note,
    })),
    extraTotal: centsToEuros(extraCents),
    channels,
    charged: pricing.chargeMessages,
    messagesCost: centsToEuros(messagesCents),
    total: centsToEuros(totalCents),
    invoice,
    baseFeeBreakdown: {
      items: monthlyLines.map(({ item, monthlyCents }) => ({
        label: item.label,
        description: item.description,
        amount: centsToEuros(item.amountCents),
        per: item.per,
        monthly: centsToEuros(monthlyCents),
      })),
      covered: centsToEuros(coveredCents),
      remainder: remainderCents > 0 ? centsToEuros(remainderCents) : null,
      remainderLabel: REMAINDER_LABEL,
      remainderDescription: REMAINDER_DESCRIPTION,
    },
    outstanding: {
      total: centsToEuros(owed.reduce((sum, p) => sum + p.cents, 0)),
      periods: owed.map((p) => ({ id: p.id, label: p.label, total: centsToEuros(p.cents) })),
    },
  };
};

// Developer only (the route enforces it). Marking paid keeps the period's total at that moment;
// marking unpaid removes the record. A period that has not ended cannot be marked paid.
export const setInvoicePaid = async (input: {
  period: unknown;
  paid: unknown;
  note?: unknown;
}): Promise<void> => {
  if (!prisma) {
    throw new Error("Database is not configured.");
  }
  if (typeof input.period !== "string" || typeof input.paid !== "boolean") {
    throw new InvoiceError("Choose a period and paid or unpaid.");
  }

  const pricing = await getPricing();
  const period = periodFromId(pricing.billingDay, input.period);
  if (!period) {
    throw new InvoiceError("Unknown period");
  }

  if (!input.paid) {
    await prisma.messageInvoice.deleteMany({ where: { periodId: period.id } });
    return;
  }

  if (period.end > new Date()) {
    throw new InvoiceError("The period has not ended yet.");
  }

  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (note.length > 200) {
    throw new InvoiceError("The note can be at most 200 characters.");
  }

  const rows = await prisma.messageUsage.findMany({
    where: { kind: { not: "test" }, sentAt: { gte: period.start, lt: period.end } },
    orderBy: { sentAt: "asc" },
    select: { sentAt: true, channel: true, recipients: true, unitPriceE4: true },
  });
  const extraSum = await prisma.messageExtraCharge.aggregate({
    where: { periodId: period.id },
    _sum: { amountCents: true },
  });
  const amountCents = periodTotalCents(rows, period, pricing, extraSum._sum.amountCents ?? 0);

  await prisma.messageInvoice.upsert({
    where: { periodId: period.id },
    create: { periodId: period.id, amountCents, note: note || null },
    update: { amountCents, note: note || null, paidAt: new Date() },
  });
};

// ---------- extra charges (developer only; the route enforces it) ----------

export class ExtraChargeError extends Error {}

const MAX_EXTRA_PER_PERIOD = 20;
const MAX_EXTRA_CENTS = 10_000_000;

// A paid period is locked, so a paid invoice never changes.
const extraChargePeriod = async (periodId: unknown): Promise<UsagePeriod> => {
  if (!prisma) {
    throw new Error("Database is not configured.");
  }
  const pricing = await getPricing();
  const period = typeof periodId === "string" ? periodFromId(pricing.billingDay, periodId) : null;
  if (!period) {
    throw new ExtraChargeError("Unknown period");
  }
  if (period.start > new Date()) {
    throw new ExtraChargeError("The period has not started yet.");
  }
  const paid = await prisma.messageInvoice.findUnique({ where: { periodId: period.id } });
  if (paid) {
    throw new ExtraChargeError("This period is marked paid. Mark it unpaid first.");
  }
  return period;
};

export const addExtraCharge = async (input: {
  period: unknown;
  label: unknown;
  amount: unknown;
  note?: unknown;
}): Promise<void> => {
  const period = await extraChargePeriod(input.period);
  const label = typeof input.label === "string" ? input.label.trim() : "";
  if (!label || label.length > 60) {
    throw new ExtraChargeError("The name must be 1 to 60 characters.");
  }
  const amountCents = parseScaled(input.amount, 2);
  if (amountCents === null || amountCents < 1 || amountCents > MAX_EXTRA_CENTS) {
    throw new ExtraChargeError("The amount must be from 0.01 to 100000.00 EUR (up to 2 decimals).");
  }
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (note.length > 140) {
    throw new ExtraChargeError("The note can be at most 140 characters.");
  }
  if (!prisma) {
    throw new Error("Database is not configured.");
  }
  const count = await prisma.messageExtraCharge.count({ where: { periodId: period.id } });
  if (count >= MAX_EXTRA_PER_PERIOD) {
    throw new ExtraChargeError(`A period can have at most ${MAX_EXTRA_PER_PERIOD} extra charges.`);
  }
  await prisma.messageExtraCharge.create({
    data: { periodId: period.id, label, amountCents, note: note || null },
  });
};

export const removeExtraCharge = async (input: { period: unknown; id: unknown }): Promise<void> => {
  const period = await extraChargePeriod(input.period);
  if (typeof input.id !== "string" || !input.id) {
    throw new ExtraChargeError("Choose an extra charge to remove.");
  }
  if (!prisma) {
    throw new Error("Database is not configured.");
  }
  await prisma.messageExtraCharge.deleteMany({ where: { id: input.id, periodId: period.id } });
};
