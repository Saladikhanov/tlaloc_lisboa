// Feature 020: replies of the staff bot to commands and button taps. Never throws.
// Never log the request URL or an error object: both contain the bot token.
import type { Button } from "@/lib/telegram-commands";

const TIMEOUT_MS = 5000;

async function call(method: string, payload: Record<string, unknown>): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return;
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) console.warn(`[telegram] ${method} failed: ${response.status}`);
  } catch {
    console.warn(`[telegram] ${method} failed: network error`);
  }
}

export const sendReply = (chatId: string, text: string, buttons?: Button[][]) =>
  call("sendMessage", {
    chat_id: chatId,
    text,
    ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}),
  });

/** Replaces a bot message; without buttons the old ones disappear. */
export const editReply = (chatId: string, messageId: number, text: string, buttons?: Button[][]) =>
  call("editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text,
    ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}),
  });

export const answerButton = (callbackId: string) => call("answerCallbackQuery", { callback_query_id: callbackId });
