// Connects the staff bot to the site (feature 020): webhook plus the command menu.
// Usage: node --env-file=.env.local scripts/telegram-webhook.mjs https://your-site.example
//        node --env-file=.env.local scripts/telegram-webhook.mjs remove
// Needs TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID and TELEGRAM_WEBHOOK_SECRET. Never prints the token.

const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chatId, TELEGRAM_WEBHOOK_SECRET: secret } = process.env;
const target = process.argv[2];

if (!token || !chatId || !secret || !target || (target !== "remove" && !target.startsWith("https://"))) {
  console.error("Set TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, TELEGRAM_WEBHOOK_SECRET and pass an https:// address or 'remove'.");
  process.exit(1);
}

async function call(method, payload) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).catch(() => null);
  const body = response ? await response.json().catch(() => ({})) : {};
  if (!body.ok) {
    console.error(`${method} failed: ${body.description ?? "no answer from Telegram"}`);
    process.exit(1);
  }
  console.log(`${method}: ok`);
}

if (target === "remove") {
  await call("deleteWebhook", {});
  await call("deleteMyCommands", { scope: { type: "chat", chat_id: chatId } });
} else {
  await call("setWebhook", {
    url: `${target.replace(/\/$/, "")}/api/telegram/webhook`,
    secret_token: secret,
    allowed_updates: ["message", "callback_query"],
  });
  await call("setMyCommands", {
    scope: { type: "chat", chat_id: chatId },
    commands: [
      { command: "close", description: "Close a day" },
      { command: "open", description: "Reopen a day" },
    ],
  });
}
