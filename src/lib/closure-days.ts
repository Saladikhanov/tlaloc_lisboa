// Which closures the Telegram bot may reopen. Pure, shared by the service and the bot.
import type { ClosureRecord } from "@/lib/closure-rules";

export const TELEGRAM_AUTHOR_PREFIX = "telegram:";

/** Today's sudden closure, and upcoming single days the bot closed itself. */
export const isReopenableByBot = (closure: ClosureRecord, today: string): boolean => {
  if (closure.reason === "sudden" && closure.startDate <= today && today <= closure.endDate) return true;
  return (
    closure.createdBy.startsWith(TELEGRAM_AUTHOR_PREFIX) &&
    closure.startDate === closure.endDate &&
    closure.startDate >= today
  );
};
