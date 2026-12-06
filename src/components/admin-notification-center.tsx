"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { isValidEmail } from "@/lib/email-validation";

type InAppOptions = { banner: boolean; sound: boolean; desktop: boolean };
type ChannelKey = "telegram" | "email" | "in_app";
type DesktopPermission = NotificationPermission | "unsupported";

type NotificationState = {
  telegram: { enabled: boolean; configured: boolean; missing: string[] };
  email: {
    enabled: boolean;
    configured: boolean;
    missing: string[];
    recipients: string[];
    usingDefault: boolean;
    defaultMasked?: string;
  };
  in_app: { enabled: boolean; options: InAppOptions };
};

type TestResult = { sent: boolean; to?: string[]; reason?: string };

type Props = {
  desktopPermission: DesktopPermission;
  onRequestDesktopPermission: () => Promise<void>;
  onTestInApp: (settings: { enabled: boolean; options: InAppOptions }) => void;
};

const MAX_RECIPIENTS = 5;

export default function AdminNotificationCenter({
  desktopPermission,
  onRequestDesktopPermission,
  onTestInApp,
}: Props) {
  const [state, setState] = useState<NotificationState | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState<ChannelKey | null>(null);
  const [messages, setMessages] = useState<Partial<Record<ChannelKey, string>>>({});
  const [tests, setTests] = useState<Partial<Record<ChannelKey, string>>>({});
  const [testing, setTesting] = useState<ChannelKey | null>(null);
  const [recipientDraft, setRecipientDraft] = useState("");
  const [recipientError, setRecipientError] = useState("");

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const response = await fetch("/api/admin/notification-settings", { cache: "no-store" });
      const json = (await response.json()) as { data?: { channels: NotificationState } };
      if (!response.ok || !json.data) {
        throw new Error("load failed");
      }
      setState(json.data.channels);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (
    channel: ChannelKey,
    body: { enabled?: boolean; options?: unknown },
  ): Promise<boolean> => {
    setBusy(channel);
    setMessages((current) => ({ ...current, [channel]: "" }));
    try {
      const response = await fetch("/api/admin/notification-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, ...body }),
      });
      const json = (await response.json()) as {
        data?: { channels: NotificationState };
        error?: string;
      };
      if (!response.ok || !json.data) {
        throw new Error(json.error ?? "Could not save settings.");
      }
      setState(json.data.channels);
      return true;
    } catch (error) {
      const text = error instanceof Error ? error.message : "Could not save settings.";
      if (channel === "email" && body.options) {
        setRecipientError(text);
      } else {
        setMessages((current) => ({ ...current, [channel]: `Not saved. ${text}` }));
      }
      return false;
    } finally {
      setBusy(null);
    }
  };

  const sendTest = async (channel: "telegram" | "email") => {
    setTesting(channel);
    setTests((current) => ({ ...current, [channel]: "" }));
    try {
      const response = await fetch("/api/admin/notification-settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel }),
      });
      const result = (await response.json()) as TestResult & { error?: string };
      const text = result.sent
        ? `Sent${result.to?.length ? ` to ${result.to.join(", ")}` : ""}.`
        : `Failed: ${result.reason ?? result.error ?? "unknown reason"}.`;
      setTests((current) => ({ ...current, [channel]: text }));
    } catch {
      setTests((current) => ({ ...current, [channel]: "Failed: could not reach the server." }));
    } finally {
      setTesting(null);
    }
  };

  const addRecipient = async (event: FormEvent) => {
    event.preventDefault();
    if (!state) {
      return;
    }
    const address = recipientDraft.trim().toLowerCase();
    setRecipientError("");
    if (!isValidEmail(address)) {
      setRecipientError("Enter a valid email address.");
      return;
    }
    if (state.email.recipients.includes(address)) {
      setRecipientError(`${address} is already in the list.`);
      return;
    }
    if (state.email.recipients.length >= MAX_RECIPIENTS) {
      setRecipientError(`Use at most ${MAX_RECIPIENTS} addresses.`);
      return;
    }
    const saved = await save("email", { options: { to: [...state.email.recipients, address] } });
    if (saved) {
      setRecipientDraft("");
    }
  };

  const removeRecipient = async (address: string) => {
    if (!state) {
      return;
    }
    setRecipientError("");
    await save("email", { options: { to: state.email.recipients.filter((item) => item !== address) } });
  };

  if (loadError) {
    return (
      <section className="card admin-nc-card" aria-live="polite">
        <h3>Notifications</h3>
        <p className="admin-nc-note">Could not load the notification settings.</p>
        <button type="button" className="btn btn-secondary" onClick={() => void load()}>
          Try again
        </button>
      </section>
    );
  }

  if (!state) {
    return (
      <section className="card admin-nc-card" aria-busy="true">
        <h3>Notifications</h3>
        <p className="admin-nc-note">Loading…</p>
      </section>
    );
  }

  const allOff = !state.telegram.enabled && !state.email.enabled && !state.in_app.enabled;
  const telegramReady = state.telegram.configured;
  const emailReady = state.email.configured;

  const stateLabel = (enabled: boolean, ready: boolean) =>
    !enabled ? "Off" : ready ? "On and ready" : "On, not set up";

  const permissionText: Record<DesktopPermission, string> = {
    granted: "Allowed on this device",
    denied: "Blocked in this browser. Allow it in the browser's site settings.",
    default: "Not asked yet on this device",
    unsupported: "Not supported by this browser",
  };

  return (
    <div className="admin-nc">
      <header className="admin-nc-head">
        <h2>Notifications</h2>
        <p className="admin-nc-note">
          Choose how staff are alerted about new reservations. Changes are shared by everyone and apply to the next booking.
          Guest emails and the booking itself are never affected.
        </p>
      </header>

      {allOff ? (
        <p className="admin-nc-warning" role="status">
          Every channel is off. New reservations are still saved and listed, but nobody will be alerted.
        </p>
      ) : null}

      <section className="card admin-nc-card" aria-labelledby="nc-telegram">
        <div className="admin-nc-row">
          <div>
            <h3 id="nc-telegram">Telegram</h3>
            <p className="admin-nc-status" data-state={!state.telegram.enabled ? "off" : telegramReady ? "ready" : "warn"}>
              {stateLabel(state.telegram.enabled, telegramReady)}
            </p>
          </div>
          <label className="ios-switch-field">
            <input
              className="ios-switch-input"
              type="checkbox"
              checked={state.telegram.enabled}
              disabled={busy === "telegram"}
              onChange={(event) => void save("telegram", { enabled: event.target.checked })}
            />
            <span className="ios-switch" aria-hidden="true" />
            <span>Telegram alerts</span>
          </label>
        </div>
        {state.telegram.enabled && !telegramReady ? (
          <p className="admin-nc-warning" role="status">
            Not delivered yet. Missing on the server: {state.telegram.missing.join(", ")}.
          </p>
        ) : null}
        <div className="admin-nc-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={testing === "telegram"}
            onClick={() => void sendTest("telegram")}
          >
            {testing === "telegram" ? "Sending…" : "Send test"}
          </button>
          <p className="admin-nc-result" aria-live="polite">{tests.telegram}</p>
        </div>
        <p className="admin-nc-note" aria-live="polite">{messages.telegram}</p>
      </section>

      <section className="card admin-nc-card" aria-labelledby="nc-email">
        <div className="admin-nc-row">
          <div>
            <h3 id="nc-email">Email</h3>
            <p className="admin-nc-status" data-state={!state.email.enabled ? "off" : emailReady ? "ready" : "warn"}>
              {stateLabel(state.email.enabled, emailReady)}
            </p>
          </div>
          <label className="ios-switch-field">
            <input
              className="ios-switch-input"
              type="checkbox"
              checked={state.email.enabled}
              disabled={busy === "email"}
              onChange={(event) => void save("email", { enabled: event.target.checked })}
            />
            <span className="ios-switch" aria-hidden="true" />
            <span>Email alerts</span>
          </label>
        </div>
        {state.email.enabled && !emailReady ? (
          <p className="admin-nc-warning" role="status">
            Not delivered yet. Missing: {state.email.missing.join(", ")}.
          </p>
        ) : null}

        <div className="admin-nc-recipients">
          <h4>Who gets the alert email</h4>
          {state.email.recipients.length > 0 ? (
            <ul className="admin-nc-list">
              {state.email.recipients.map((address) => (
                <li key={address}>
                  <span>{address}</span>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busy === "email"}
                    aria-label={`Remove ${address}`}
                    onClick={() => void removeRecipient(address)}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="admin-nc-note">
              {state.email.defaultMasked
                ? `Using the server default address (${state.email.defaultMasked}). Add your own below to replace it.`
                : "No address set. Add at least one so staff emails can be sent."}
            </p>
          )}
          <form className="admin-nc-add" onSubmit={addRecipient} noValidate>
            <label htmlFor="nc-recipient">Add an address</label>
            <div className="admin-nc-add-row">
              <input
                id="nc-recipient"
                type="email"
                inputMode="email"
                autoComplete="off"
                value={recipientDraft}
                aria-invalid={Boolean(recipientError)}
                aria-describedby={recipientError ? "nc-recipient-error" : undefined}
                onChange={(event) => {
                  setRecipientDraft(event.target.value);
                  setRecipientError("");
                }}
                disabled={state.email.recipients.length >= MAX_RECIPIENTS}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={busy === "email" || state.email.recipients.length >= MAX_RECIPIENTS}
              >
                Add
              </button>
            </div>
            {recipientError ? (
              <p id="nc-recipient-error" className="admin-nc-error" role="alert">
                {recipientError}
              </p>
            ) : null}
          </form>
        </div>

        <div className="admin-nc-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={testing === "email"}
            onClick={() => void sendTest("email")}
          >
            {testing === "email" ? "Sending…" : "Send test"}
          </button>
          <p className="admin-nc-result" aria-live="polite">{tests.email}</p>
        </div>
        <p className="admin-nc-note" aria-live="polite">{messages.email}</p>
      </section>

      <section className="card admin-nc-card" aria-labelledby="nc-inapp">
        <div className="admin-nc-row">
          <div>
            <h3 id="nc-inapp">In the back office</h3>
            <p className="admin-nc-status" data-state={state.in_app.enabled ? "ready" : "off"}>
              {state.in_app.enabled ? "On" : "Off"}
            </p>
          </div>
          <label className="ios-switch-field">
            <input
              className="ios-switch-input"
              type="checkbox"
              checked={state.in_app.enabled}
              disabled={busy === "in_app"}
              onChange={(event) => void save("in_app", { enabled: event.target.checked })}
            />
            <span className="ios-switch" aria-hidden="true" />
            <span>In-app alerts</span>
          </label>
        </div>
        <p className="admin-nc-note">
          The reservation list always updates live. These options control the extra alert on every open admin page.
        </p>
        <div className="admin-nc-options">
          {(
            [
              ["banner", "Banner"],
              ["sound", "Sound"],
              ["desktop", "Desktop notification"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="ios-switch-field">
              <input
                className="ios-switch-input"
                type="checkbox"
                checked={state.in_app.options[key]}
                disabled={busy === "in_app" || !state.in_app.enabled}
                onChange={(event) => void save("in_app", { options: { [key]: event.target.checked } })}
              />
              <span className="ios-switch" aria-hidden="true" />
              <span>{label}</span>
            </label>
          ))}
        </div>
        <div className="admin-nc-device">
          <p className="admin-nc-note">
            Desktop notifications on this device: <strong>{permissionText[desktopPermission]}</strong>
          </p>
          {desktopPermission === "default" ? (
            <button type="button" className="btn btn-secondary" onClick={() => void onRequestDesktopPermission()}>
              Allow on this device
            </button>
          ) : null}
        </div>
        <div className="admin-nc-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              onTestInApp({ enabled: state.in_app.enabled, options: state.in_app.options });
              setTests((current) => ({
                ...current,
                in_app:
                  state.in_app.enabled && Object.values(state.in_app.options).some(Boolean)
                    ? "Test shown on this device."
                    : "Nothing to show: in-app alerts or all options are off.",
              }));
            }}
          >
            Send test
          </button>
          <p className="admin-nc-result" aria-live="polite">{tests.in_app}</p>
        </div>
        <p className="admin-nc-note" aria-live="polite">{messages.in_app}</p>
      </section>
    </div>
  );
}
