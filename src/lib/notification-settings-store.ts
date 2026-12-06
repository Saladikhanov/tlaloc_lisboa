// Central staff-notification settings (feature 007): one row per event and channel.
// A missing row means the default, so nothing changes until staff touch the settings, and
// a failed read means "enabled" so an outage never silences alerts.
import { isValidEmail } from "@/lib/email-validation";
import { prisma } from "@/lib/prisma";

export type NotificationEvent = "new_reservation";
export type NotificationChannel = "telegram" | "email" | "in_app";

export const NOTIFICATION_EVENTS: NotificationEvent[] = ["new_reservation"];
export const NOTIFICATION_CHANNELS: NotificationChannel[] = ["telegram", "email", "in_app"];
export const DEFAULT_EVENT: NotificationEvent = "new_reservation";
export const MAX_RECIPIENTS = 5;

export type InAppOptions = { banner: boolean; sound: boolean; desktop: boolean };

export type NotificationSettings = {
  telegram: { enabled: boolean };
  email: { enabled: boolean; recipients: string[] };
  in_app: { enabled: boolean; options: InAppOptions };
};

export type SaveNotificationSettingInput = {
  event?: string;
  channel: string;
  enabled?: unknown;
  options?: unknown;
};

const DEFAULT_IN_APP: InAppOptions = { banner: true, sound: false, desktop: false };

export const defaultNotificationSettings = (): NotificationSettings => ({
  telegram: { enabled: true },
  email: { enabled: true, recipients: [] },
  in_app: { enabled: true, options: { ...DEFAULT_IN_APP } },
});

export class NotificationSettingsError extends Error {}

export const isNotificationEvent = (value: unknown): value is NotificationEvent =>
  typeof value === "string" && (NOTIFICATION_EVENTS as string[]).includes(value);

export const isNotificationChannel = (value: unknown): value is NotificationChannel =>
  typeof value === "string" && (NOTIFICATION_CHANNELS as string[]).includes(value);

const asObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const readRecipients = (options: unknown): string[] => {
  const to = asObject(options).to;
  if (!Array.isArray(to)) {
    return [];
  }
  return to.filter((item): item is string => typeof item === "string" && isValidEmail(item)).slice(0, MAX_RECIPIENTS);
};

const readInApp = (options: unknown): InAppOptions => {
  const raw = asObject(options);
  return {
    banner: typeof raw.banner === "boolean" ? raw.banner : DEFAULT_IN_APP.banner,
    sound: typeof raw.sound === "boolean" ? raw.sound : DEFAULT_IN_APP.sound,
    desktop: typeof raw.desktop === "boolean" ? raw.desktop : DEFAULT_IN_APP.desktop,
  };
};

export const getNotificationSettings = async (
  event: NotificationEvent = DEFAULT_EVENT,
): Promise<NotificationSettings> => {
  const settings = defaultNotificationSettings();
  if (!prisma) {
    return settings;
  }

  try {
    const rows = await prisma.notificationPreference.findMany({ where: { event } });
    for (const row of rows) {
      if (row.channel === "telegram") {
        settings.telegram.enabled = row.enabled;
      } else if (row.channel === "email") {
        settings.email.enabled = row.enabled;
        settings.email.recipients = readRecipients(row.options);
      } else if (row.channel === "in_app") {
        settings.in_app.enabled = row.enabled;
        settings.in_app.options = readInApp(row.options);
      }
    }
  } catch {
    // Keep the defaults: alerts keep working if the settings cannot be read.
  }
  return settings;
};

const parseRecipients = (value: unknown): string[] => {
  const to = asObject(value).to;
  if (!Array.isArray(to)) {
    throw new NotificationSettingsError("Recipients must be a list of email addresses.");
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of to) {
    if (typeof item !== "string") {
      throw new NotificationSettingsError("Recipients must be email addresses.");
    }
    const address = item.trim().toLowerCase();
    if (!isValidEmail(address)) {
      throw new NotificationSettingsError(`"${item.trim().slice(0, 80)}" is not a valid email address.`);
    }
    if (seen.has(address)) {
      throw new NotificationSettingsError(`${address} is listed twice.`);
    }
    seen.add(address);
    result.push(address);
  }
  if (result.length > MAX_RECIPIENTS) {
    throw new NotificationSettingsError(`Use at most ${MAX_RECIPIENTS} recipient addresses.`);
  }
  return result;
};

const parseInApp = (value: unknown, current: InAppOptions): InAppOptions => {
  const raw = asObject(value);
  const next = { ...current };
  for (const key of ["banner", "sound", "desktop"] as const) {
    if (raw[key] === undefined) {
      continue;
    }
    if (typeof raw[key] !== "boolean") {
      throw new NotificationSettingsError(`${key} must be on or off.`);
    }
    next[key] = raw[key] as boolean;
  }
  return next;
};

export const saveNotificationSetting = async (
  input: SaveNotificationSettingInput,
): Promise<NotificationSettings> => {
  const event = input.event ?? DEFAULT_EVENT;
  if (!isNotificationEvent(event)) {
    throw new NotificationSettingsError("Unknown notification event.");
  }
  if (!isNotificationChannel(input.channel)) {
    throw new NotificationSettingsError("Unknown notification channel.");
  }
  if (input.enabled !== undefined && typeof input.enabled !== "boolean") {
    throw new NotificationSettingsError("enabled must be true or false.");
  }
  if (!prisma) {
    throw new Error("DATABASE_URL is not configured.");
  }

  const channel = input.channel;
  const current = await getNotificationSettings(event);
  let options: Record<string, unknown> | undefined;

  if (input.options !== undefined) {
    if (channel === "telegram") {
      throw new NotificationSettingsError("Telegram has no extra options.");
    }
    options =
      channel === "email"
        ? { to: parseRecipients(input.options) }
        : { ...parseInApp(input.options, current.in_app.options) };
  }

  const enabled = input.enabled ?? current[channel].enabled;
  const optionsJson = options as never;

  await prisma.notificationPreference.upsert({
    where: { event_channel: { event, channel } },
    create: { event, channel, enabled, ...(options ? { options: optionsJson } : {}) },
    update: { enabled, ...(options ? { options: optionsJson } : {}) },
  });

  return getNotificationSettings(event);
};

export const isStaffChannelEnabled = async (
  channel: NotificationChannel,
  event: NotificationEvent = DEFAULT_EVENT,
): Promise<boolean> => (await getNotificationSettings(event))[channel].enabled;

// Saved recipients win; otherwise the server default; otherwise nobody.
export const resolveStaffRecipients = (saved: string[]): string[] => {
  if (saved.length > 0) {
    return saved;
  }
  const fallback = process.env.RESERVATION_NOTIFY_EMAIL?.trim();
  return fallback ? [fallback] : [];
};

export const getEffectiveStaffRecipients = async (): Promise<string[]> =>
  resolveStaffRecipients((await getNotificationSettings()).email.recipients);
