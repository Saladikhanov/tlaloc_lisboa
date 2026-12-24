import { reportProblemLater } from "@/lib/health-report";
import nodemailer from "nodemailer";
import type { Locale, ReservationRecord } from "@/lib/types";
import {
  createReservationConfirmUrl,
  resolveAppBaseUrl,
} from "@/lib/reservation-confirmation";
import { LANDLINE_DISPLAY, LANDLINE_TEL } from "@/lib/contact";
import { recordMessageUsage, type UsageKind } from "@/lib/message-usage-store";
import {
  getNotificationSettings,
  isStaffChannelEnabled,
  resolveStaffRecipients,
} from "@/lib/notification-settings-store";
import {
  buildGuestConfirmedEmail,
  buildGuestEmail,
  buildStaffEmail,
  type BuiltEmail,
  type EmailReservation,
} from "@/lib/email-templates";

type NotificationStatus = {
  channel: "email" | "whatsapp" | "telegram";
  sent: boolean;
  reason?: string;
};

const isPt = (locale: Locale): boolean => locale === "pt";

// A booking made under the name "Test" is flagged isTest. Everything it triggers is recorded as a
// test message, so trying the notifications never shows up as billable usage.
const usageKindFor = (reservation: ReservationRecord, kind: UsageKind): UsageKind =>
  reservation.isTest ? "test" : kind;

const EMAIL_CONTACT = { phoneDisplay: LANDLINE_DISPLAY, phoneTel: LANDLINE_TEL };

const toEmailReservation = (reservation: ReservationRecord): EmailReservation => ({
  locale: reservation.locale,
  greetingName: reservation.fullName,
  fullName: reservation.fullName,
  date: reservation.date,
  time: reservation.time,
  guests: String(reservation.guests),
  phone: reservation.phone,
  notes: reservation.otherInfo,
  baseUrl: resolveAppBaseUrl(),
  contact: EMAIL_CONTACT,
});

const readSmtpConfig = () => {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT ?? "587");
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM ?? user;

  if (!host || !user || !pass || !from) {
    return null;
  }

  return {
    host,
    port,
    user,
    pass,
    from,
  };
};

const MISSING_SMTP_REASON = "Missing SMTP_HOST/SMTP_USER/SMTP_PASS/SMTP_FROM.";

const createMailTransport = (config: NonNullable<ReturnType<typeof readSmtpConfig>>) =>
  nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

// Best-effort: never throws. The staff message and the guest message are decided
// separately: staff settings (on/off and recipients) never affect the guest email, and a
// failure of either is logged and reported as "not sent" without affecting the reservation.
const deliverReservationEmails = async (
  guest: { to?: string; mail: BuiltEmail },
  staff: BuiltEmail,
  isTest: boolean,
): Promise<NotificationStatus> => {
  const config = readSmtpConfig();
  if (!config) {
    return { channel: "email", sent: false, reason: MISSING_SMTP_REASON };
  }

  const settings = await getNotificationSettings();
  const staffTo = settings.email.enabled ? resolveStaffRecipients(settings.email.recipients) : [];
  const staffNote = !settings.email.enabled
    ? "Staff email disabled in settings."
    : staffTo.length === 0
      ? "No staff email address."
      : undefined;

  try {
    const transporter = createMailTransport(config);

    // Each job records one usage entry when it was really sent (never when it failed).
    const jobs: Promise<unknown>[] = [];
    if (staffTo.length > 0) {
      jobs.push(
        transporter
          .sendMail({
            from: config.from,
            to: staffTo,
            subject: staff.subject,
            text: staff.text,
            html: staff.html,
          })
          .then((info) =>
            recordMessageUsage({
              channel: "email",
              kind: isTest ? "test" : "staff_alert",
              recipients: staffTo.length,
            }).then(
              () => info,
            ),
          ),
      );
    }
    if (guest.to) {
      jobs.push(
        transporter
          .sendMail({
            from: config.from,
            to: guest.to,
            subject: guest.mail.subject,
            text: guest.mail.text,
            html: guest.mail.html,
          })
          .then((info) =>
            recordMessageUsage({ channel: "email", kind: isTest ? "test" : "guest_request" }).then(
              () => info,
            ),
          ),
      );
    }

    if (jobs.length === 0) {
      return { channel: "email", sent: false, reason: staffNote ?? "Nothing to send." };
    }

    const results = await Promise.allSettled(jobs);
    const failed = results.filter(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    if (failed.length > 0) {
      const first = failed[0].reason;
      const reason = (first instanceof Error ? first.message : "Unknown email error").slice(0, 160);
      console.warn(`[email] failed: ${reason}`);
      reportProblemLater({ kind: "notification_failed", place: "email", message: reason, errorName: "EmailSendFailed" });
      return { channel: "email", sent: false, reason };
    }

    return { channel: "email", sent: true, ...(staffNote ? { reason: staffNote } : {}) };
  } catch (error) {
    const reason = (error instanceof Error ? error.message : "Unknown email error").slice(0, 160);
    console.warn(`[email] failed: ${reason}`);
    reportProblemLater({ kind: "notification_failed", place: "email", message: reason, errorName: "EmailSendFailed" });
    return { channel: "email", sent: false, reason };
  }
};

const sendTwilioWhatsApp = async (
  to: string,
  body: string,
): Promise<Response> => {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_WHATSAPP_FROM;

  if (!accountSid || !authToken || !from) {
    throw new Error(
      "Missing TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN/TWILIO_WHATSAPP_FROM.",
    );
  }

  const form = new URLSearchParams({
    From: from,
    To: to,
    Body: body,
  });

  const auth = Buffer.from(`${accountSid}:${authToken}`).toString("base64");

  return fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form,
    },
  );
};

export const sendReservationEmails = async (
  reservation: ReservationRecord,
  options: { skipGuest?: boolean } = {},
): Promise<NotificationStatus> => {
  const input = toEmailReservation(reservation);
  return deliverReservationEmails(
    {
      to: options.skipGuest ? undefined : reservation.email?.trim() || undefined,
      mail: buildGuestEmail(input),
    },
    buildStaffEmail({
      ...input,
      locale: "en",
      confirmUrl: createReservationConfirmUrl(reservation.id),
    }),
    reservation.isTest,
  );
};

export const sendReservationWhatsApp = async (
  reservation: ReservationRecord,
): Promise<NotificationStatus> => {
  const notifyTo = process.env.WHATSAPP_NOTIFY_TO;

  if (!notifyTo) {
    return {
      channel: "whatsapp",
      sent: false,
      reason: "Missing WHATSAPP_NOTIFY_TO.",
    };
  }

  try {
    const locale = reservation.locale;
    const guestBody = isPt(locale)
      ? `Tláloc Restaurant: pedido de reserva recebido para ${reservation.date} às ${reservation.time}. Vamos confirmar em breve.`
      : `Tláloc Restaurant: reservation request received for ${reservation.date} at ${reservation.time}. We will confirm shortly.`;
    const teamBody = `New reservation from ${reservation.fullName} on ${reservation.date} ${reservation.time} for ${reservation.guests} guests.`;

    const guestTo = reservation.phone.startsWith("whatsapp:")
      ? reservation.phone
      : `whatsapp:${reservation.phone}`;
    const teamTo = notifyTo.startsWith("whatsapp:")
      ? notifyTo
      : `whatsapp:${notifyTo}`;

    const [guestResponse, teamResponse] = await Promise.all([
      sendTwilioWhatsApp(guestTo, guestBody),
      sendTwilioWhatsApp(teamTo, teamBody),
    ]);
    // Count each message that was accepted, even if the other one failed.
    if (guestResponse.ok) {
      await recordMessageUsage({ channel: "whatsapp", kind: usageKindFor(reservation, "guest_request") });
    }
    if (teamResponse.ok) {
      await recordMessageUsage({ channel: "whatsapp", kind: usageKindFor(reservation, "staff_alert") });
    }
    if (!guestResponse.ok || !teamResponse.ok) {
      throw new Error("Failed to send WhatsApp message.");
    }

    return { channel: "whatsapp", sent: true };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown WhatsApp error";
    reportProblemLater({ kind: "notification_failed", place: "whatsapp", message: reason, errorName: "WhatsAppSendFailed" });
    return { channel: "whatsapp", sent: false, reason };
  }
};

const TELEGRAM_NOTES_MAX = 500;
const TELEGRAM_TIMEOUT_MS = 5000;

const telegramField = (value: string | undefined, max?: number): string => {
  const text = (value ?? "").trim();
  if (!text) {
    return "-";
  }
  return max && text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

const telegramText = (fields: {
  name: string;
  date: string;
  time: string;
  guests: string | number;
  phone: string;
  notes?: string;
}): string =>
  [
    "New reservation request",
    `Name: ${telegramField(fields.name)}`,
    `Date: ${fields.date}   Time: ${fields.time}`,
    `Guests: ${fields.guests}`,
    `Phone: ${telegramField(fields.phone)}`,
    `Notes: ${telegramField(fields.notes, TELEGRAM_NOTES_MAX)}`,
  ].join("\n");

// Best-effort staff alert. Never throws; logs a warning when skipped or failed.
// Never log the request URL (contains the bot token) or the confirm URL (signed token).
const postTelegramMessage = async (
  text: string,
  confirmUrl: string | undefined,
  usageKind: UsageKind,
): Promise<NotificationStatus> => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    console.warn("[telegram] skipped: missing TELEGRAM_BOT_TOKEN/TELEGRAM_CHAT_ID");
    return {
      channel: "telegram",
      sent: false,
      reason: "Missing TELEGRAM_BOT_TOKEN/TELEGRAM_CHAT_ID.",
    };
  }

  const canUseButton = Boolean(confirmUrl?.startsWith("https://"));
  if (confirmUrl && !canUseButton) {
    console.warn(
      "[telegram] Confirm button omitted: base URL is not HTTPS (Telegram rejects it).",
    );
  }

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: text.slice(0, 4000),
        disable_web_page_preview: true,
        ...(canUseButton
          ? {
              reply_markup: {
                inline_keyboard: [[{ text: "Confirm", url: confirmUrl as string }]],
              },
            }
          : {}),
      }),
      signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
    });

    if (!response.ok) {
      let description = "";
      try {
        const body = (await response.json()) as { description?: string };
        description = body.description ?? "";
      } catch {
        // ignore unreadable error body
      }
      const reason = `${response.status} ${description}`.trim();
      console.warn(`[telegram] failed: ${reason}`);
      reportProblemLater({ kind: "notification_failed", place: "staff telegram", message: reason, errorName: "TelegramSendFailed" });
      return { channel: "telegram", sent: false, reason };
    }

    await recordMessageUsage({ channel: "telegram", kind: usageKind });
    return { channel: "telegram", sent: true };
  } catch (error) {
    const reason =
      error instanceof Error && error.name === "TimeoutError"
        ? "timeout"
        : "network error";
    console.warn(`[telegram] failed: ${reason}`);
    reportProblemLater({ kind: "notification_failed", place: "staff telegram", message: reason, errorName: "TelegramSendFailed" });
    return { channel: "telegram", sent: false, reason };
  }
};

const sendTelegramAlert = async (
  text: string,
  confirmUrl: string,
  usageKind: UsageKind,
): Promise<NotificationStatus> => {
  if (!(await isStaffChannelEnabled("telegram"))) {
    return { channel: "telegram", sent: false, reason: "Disabled in settings." };
  }
  return postTelegramMessage(text, confirmUrl, usageKind);
};

// Feature 020: tells staff that a closure was added or removed. Follows the Telegram on/off switch.
export const sendClosureStaffMessage = async (text: string): Promise<NotificationStatus> => {
  if (!(await isStaffChannelEnabled("telegram"))) {
    return { channel: "telegram", sent: false, reason: "Disabled in settings." };
  }
  return postTelegramMessage(text, undefined, "staff_alert");
};

// Settings-page test: ignores the on/off switch, sends a clearly marked plain message.
export const sendTelegramTestMessage = (): Promise<NotificationStatus> =>
  postTelegramMessage(
    "TEST: Tláloc back office notification test. No reservation was created.",
    undefined,
    "test",
  );

// Settings-page test for the staff email: ignores the on/off switch.
export const sendStaffTestEmail = async (to: string[]): Promise<NotificationStatus> => {
  const config = readSmtpConfig();
  if (!config) {
    return { channel: "email", sent: false, reason: MISSING_SMTP_REASON };
  }
  if (to.length === 0) {
    return { channel: "email", sent: false, reason: "No staff email address." };
  }
  try {
    await createMailTransport(config).sendMail({
      from: config.from,
      to,
      subject: "TEST: Tláloc back office notification",
      text: "This is a test of the staff notification email. No reservation was created.",
    });
    await recordMessageUsage({ channel: "email", kind: "test", recipients: to.length });
    return { channel: "email", sent: true };
  } catch (error) {
    const reason = (error instanceof Error ? error.message : "Unknown email error").slice(0, 160);
    console.warn(`[email] test failed: ${reason}`);
    return { channel: "email", sent: false, reason };
  }
};

export const sendReservationTelegram = (
  reservation: ReservationRecord,
): Promise<NotificationStatus> =>
  sendTelegramAlert(
    telegramText({
      name: reservation.fullName,
      date: reservation.date,
      time: reservation.time,
      guests: reservation.guests,
      phone: reservation.phone,
      notes: reservation.otherInfo,
    }),
    createReservationConfirmUrl(reservation.id),
    usageKindFor(reservation, "staff_alert"),
  );

// Guest-only "reservation confirmed" email. Best-effort: never throws, and the log line
// carries no address or secret.
export const sendGuestConfirmedEmail = async (
  reservation: ReservationRecord,
): Promise<NotificationStatus> => {
  const to = reservation.email?.trim();
  if (!to) {
    return { channel: "email", sent: false, reason: "No guest email." };
  }

  const config = readSmtpConfig();
  if (!config) {
    return { channel: "email", sent: false, reason: MISSING_SMTP_REASON };
  }

  try {
    const mail = buildGuestConfirmedEmail(toEmailReservation(reservation));
    await createMailTransport(config).sendMail({
      from: config.from,
      to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
    await recordMessageUsage({ channel: "email", kind: usageKindFor(reservation, "guest_confirmed") });
    return { channel: "email", sent: true };
  } catch (error) {
    const reason = (error instanceof Error ? error.message : "Unknown email error").slice(0, 160);
    console.warn(`[email] confirmation failed: ${reason}`);
    return { channel: "email", sent: false, reason };
  }
};
