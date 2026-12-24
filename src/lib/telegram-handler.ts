// Feature 020: carries out one allowed command or button tap.
import { closeDay, reopenDay } from "@/lib/closure-service";
import { affectedBookings, closureOn, lisbonToday } from "@/lib/closure-rules";
import { TELEGRAM_AUTHOR_PREFIX } from "@/lib/closure-days";
import { formatDay } from "@/lib/closure-format";
import { listClosuresFrom } from "@/lib/closure-store";
import { listReservations } from "@/lib/reservation-store";
import { listWorkingHours } from "@/lib/working-hours-store";
import { answerButton, editReply, sendReply } from "@/lib/telegram-bot";
import { confirmKeyboard, dayKeyboard, daysToClose, daysToReopen, type BotEvent } from "@/lib/telegram-commands";
import { claimPendingAction, createPendingAction } from "@/lib/telegram-pending-store";

const EXPIRED = "Expired, send the command again.";

async function daysFor(action: "close" | "open", today: string): Promise<string[]> {
  const closures = await listClosuresFrom(today);
  if (action === "open") return daysToReopen(today, closures);
  const hours = await listWorkingHours();
  return daysToClose(today, closures, hours.filter((day) => day.isClosed).map((day) => day.weekday));
}

export async function handleBotEvent(event: BotEvent): Promise<void> {
  const today = lisbonToday();

  if (event.type === "command") {
    const dates = await daysFor(event.command, today);
    if (dates.length === 0) {
      const text =
        event.command === "open"
          ? "There is nothing to reopen from here. Use the back office."
          : "There is no open day to close in the next 14 days.";
      return sendReply(event.chatId, text);
    }
    return sendReply(
      event.chatId,
      event.command === "close" ? "Which day do you want to close?" : "Which day do you want to reopen?",
      dayKeyboard(event.command, dates, today),
    );
  }

  const { button, chatId, messageId, user } = event;
  await answerButton(event.callbackId);

  if (button.kind === "pick") {
    // The list may be old, so check the day again.
    if (!(await daysFor(button.action, today)).includes(button.date)) {
      return editReply(chatId, messageId, EXPIRED);
    }
    const pendingId = await createPendingAction({ action: button.action, date: button.date, telegramUserId: user.id });
    let question = `Reopen ${formatDay(button.date, "en")}?`;
    if (button.action === "close") {
      // Only the number: guest names and phones never go into the chat.
      const count = affectedBookings(await listReservations(), button.date, button.date, today).length;
      question = `Close ${formatDay(button.date, "en")}? ${count} booking${count === 1 ? "" : "s"} on that day.`;
    }
    return editReply(chatId, messageId, `${question}\nAsked by ${user.name}.`, confirmKeyboard(pendingId));
  }

  const pending = await claimPendingAction(button.pendingId, user.id);
  // Someone else's tap leaves the question in place for the person who asked.
  if (!pending) {
    return sendReply(chatId, EXPIRED);
  }
  if (button.kind === "cancel") {
    return editReply(chatId, messageId, "Cancelled. Nothing changed.");
  }

  const actor = `${TELEGRAM_AUTHOR_PREFIX}${user.name} (${user.id})`;
  const result =
    pending.action === "close" ? await closeDay(pending.date, actor) : await reopenDay(pending.date, actor);
  if (!result.ok) return editReply(chatId, messageId, result.error);

  const stillClosed = closureOn(await listClosuresFrom(today), pending.date);
  return editReply(
    chatId,
    messageId,
    stillClosed
      ? `Done. ${formatDay(pending.date, "en")} is closed.`
      : `Done. ${formatDay(pending.date, "en")} is open again.`,
  );
}
