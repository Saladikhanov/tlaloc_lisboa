// Reports whether each staff channel is ready to deliver, in plain words. Never returns
// tokens, passwords or the unmasked server default address.
import {
  getNotificationSettings,
  type InAppOptions,
  type NotificationSettings,
} from "@/lib/notification-settings-store";

export type ChannelStatus = { configured: boolean; missing: string[] };

export type NotificationState = {
  event: "new_reservation";
  channels: {
    telegram: { enabled: boolean } & ChannelStatus;
    email: {
      enabled: boolean;
      recipients: string[];
      usingDefault: boolean;
      defaultMasked?: string;
    } & ChannelStatus;
    in_app: { enabled: boolean; options: InAppOptions };
  };
};

export const maskEmail = (address: string): string => {
  const [local, domain] = address.split("@");
  if (!local || !domain) {
    return "***";
  }
  return `${local.slice(0, 1)}***@${domain}`;
};

export const telegramStatus = (): ChannelStatus => {
  const missing: string[] = [];
  if (!process.env.TELEGRAM_BOT_TOKEN?.trim()) {
    missing.push("Telegram bot");
  }
  if (!process.env.TELEGRAM_CHAT_ID?.trim()) {
    missing.push("Telegram chat");
  }
  return { configured: missing.length === 0, missing };
};

export const emailSenderConfigured = (): boolean =>
  Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim() &&
      process.env.SMTP_FROM?.trim(),
  );

export const emailStatus = (saved: string[]): ChannelStatus & { usingDefault: boolean; defaultMasked?: string } => {
  const fallback = process.env.RESERVATION_NOTIFY_EMAIL?.trim();
  const missing: string[] = [];
  if (!emailSenderConfigured()) {
    missing.push("Email sender settings");
  }
  if (saved.length === 0 && !fallback) {
    missing.push("Staff email address");
  }
  return {
    configured: missing.length === 0,
    missing,
    usingDefault: saved.length === 0,
    defaultMasked: fallback ? maskEmail(fallback) : undefined,
  };
};

export const buildNotificationState = (settings: NotificationSettings): NotificationState => ({
  event: "new_reservation",
  channels: {
    telegram: { enabled: settings.telegram.enabled, ...telegramStatus() },
    email: {
      enabled: settings.email.enabled,
      recipients: settings.email.recipients,
      ...emailStatus(settings.email.recipients),
    },
    in_app: { enabled: settings.in_app.enabled, options: settings.in_app.options },
  },
});

export const getNotificationState = async (): Promise<NotificationState> =>
  buildNotificationState(await getNotificationSettings());
