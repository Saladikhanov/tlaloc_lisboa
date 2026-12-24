// Feature 020: what the staff bot understands. Pure: parsing, permissions, day lists and button data.
import { addDays, closureOn, weekdayOf, isRealDate, type ClosureRecord } from "@/lib/closure-rules";
import { isReopenableByBot } from "@/lib/closure-days";

export const PICKER_DAYS = 14;

export type TelegramUser = { id: string; name: string };

export type BotEvent =
  | { type: "command"; command: "close" | "open"; chatId: string; user: TelegramUser }
  | {
      type: "button";
      button:
        | { kind: "pick"; action: "close" | "open"; date: string }
        | { kind: "confirm" | "cancel"; pendingId: string };
      chatId: string;
      messageId: number;
      callbackId: string;
      user: TelegramUser;
    };

export const parseAllowedIds = (value: string | undefined): string[] =>
  (value ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => /^\d+$/.test(id));

type From = { id?: number; first_name?: string };
type Update = {
  message?: { text?: string; chat?: { id?: number }; from?: From };
  callback_query?: {
    id?: string;
    data?: string;
    from?: From;
    message?: { message_id?: number; chat?: { id?: number } };
  };
};

const toUser = (from: From | undefined): TelegramUser | null =>
  from?.id ? { id: String(from.id), name: from.first_name?.slice(0, 40) || "unknown" } : null;

const parseButton = (data: string) => {
  const pick = /^p:([co]):(\d{4}-\d{2}-\d{2})$/.exec(data);
  if (pick && isRealDate(pick[2])) {
    return { kind: "pick" as const, action: pick[1] === "c" ? ("close" as const) : ("open" as const), date: pick[2] };
  }
  const pending = /^([cx]):([a-z0-9]{1,40})$/i.exec(data);
  if (pending) {
    return { kind: pending[1] === "c" ? ("confirm" as const) : ("cancel" as const), pendingId: pending[2] };
  }
  return null;
};

/** null for anything that is not one of our commands or buttons. Permission is checked by the caller. */
export function parseUpdate(raw: unknown): BotEvent | null {
  const update = (raw ?? {}) as Update;

  const message = update.message;
  if (message?.text && message.chat?.id) {
    // In a group, the command menu sends "/close@BotName".
    const match = /^\/(close|open)(@\w+)?(\s|$)/.exec(message.text.trim());
    const user = toUser(message.from);
    if (!match || !user) return null;
    return { type: "command", command: match[1] as "close" | "open", chatId: String(message.chat.id), user };
  }

  const callback = update.callback_query;
  if (callback?.id && callback.data && callback.message?.message_id && callback.message.chat?.id) {
    const user = toUser(callback.from);
    const button = parseButton(callback.data);
    if (!user || !button) return null;
    return {
      type: "button",
      button,
      chatId: String(callback.message.chat.id),
      messageId: callback.message.message_id,
      callbackId: callback.id,
      user,
    };
  }

  return null;
}

/** The next 14 days, today included, without closed ones and weekly closed days. */
export const daysToClose = (
  today: string,
  closures: readonly ClosureRecord[],
  closedWeekdays: readonly number[],
): string[] =>
  Array.from({ length: PICKER_DAYS }, (_, index) => addDays(today, index)).filter(
    (date) => !closureOn(closures, date) && !closedWeekdays.includes(weekdayOf(date)),
  );

/** Today's sudden closure, and upcoming single days the bot closed. */
export const daysToReopen = (today: string, closures: readonly ClosureRecord[]): string[] =>
  closures
    .filter((closure) => isReopenableByBot(closure, today))
    .map((closure) => (closure.startDate < today ? today : closure.startDate))
    .sort();

export const dayLabel = (date: string, today: string): string => {
  if (date === today) return "Today";
  if (date === addDays(today, 1)) return "Tomorrow";
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${date}T12:00:00Z`))
    .replace(",", "");
};

export type Button = { text: string; callback_data: string };

/** Day buttons, two per row. */
export function dayKeyboard(action: "close" | "open", dates: readonly string[], today: string): Button[][] {
  const letter = action === "close" ? "c" : "o";
  const rows: Button[][] = [];
  dates.forEach((date, index) => {
    const button = { text: dayLabel(date, today), callback_data: `p:${letter}:${date}` };
    if (index % 2 === 0) rows.push([button]);
    else rows[rows.length - 1].push(button);
  });
  return rows;
}

export const confirmKeyboard = (pendingId: string): Button[][] => [
  [
    { text: "Confirm", callback_data: `c:${pendingId}` },
    { text: "Cancel", callback_data: `x:${pendingId}` },
  ],
];
