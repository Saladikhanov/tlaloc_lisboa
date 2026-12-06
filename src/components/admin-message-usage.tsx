"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

type Channel = "email" | "telegram" | "whatsapp";

type ChannelSummary = {
  channel: Channel;
  configured: boolean;
  kinds: { guest_request: number; guest_confirmed: number; staff_alert: number };
  billable: number;
  tests: number;
  free: number;
  before: number;
  unitPrices: string[];
  cost: string;
};

type PeriodStatus = "open" | "unpaid" | "paid";

type BaseFeeItem = { label: string; amount: string; per: "month" | "year"; description: string };

type Pricing = {
  baseFeeItems: BaseFeeItem[];
  baseFee: string;
  nextBaseFee: string | null;
  nextBaseFeeFrom: string | null;
  setupPrice: string | null;
  setupMonthly: string | null;
  setupFrom: string | null;
  emailFreeAllowance: number;
  emailStartCount: number | null;
  emailStartPeriod: string | null;
  documentIssuer: string | null;
  documentFooter: string | null;
  billingDay: number;
  chargeMessages: boolean;
  billingStart: string | null;
  email: string;
  telegram: string;
  whatsapp: string;
};

type Summary = {
  role: "admin" | "developer";
  period: { id: string; label: string };
  periods: { id: string; label: string; status: PeriodStatus }[];
  firstRecordedAt: string | null;
  totalRecords: number;
  pricing: Pricing;
  baseFee: string;
  upcomingFee: { from: string; fromLabel: string; baseFee: string } | null;
  extraCharges: { id: string; label: string; amount: string; note: string | null }[];
  extraTotal: string;
  setup: {
    price: string;
    monthly: string;
    fromLabel: string;
    periodsCounted: number;
    paid: string;
    remaining: string;
    percent: number;
    paidOffByLabel: string;
    done: boolean;
  } | null;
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

const STATUS_LABEL: Record<PeriodStatus, string> = {
  open: "in progress",
  unpaid: "unpaid",
  paid: "paid",
};

const CHANNEL_LABEL: Record<Channel, string> = {
  email: "Email",
  telegram: "Telegram",
  whatsapp: "WhatsApp",
};

const euros = (amount: string) => `€${amount}`;
// Larger amounts (setup balance) get a thousands separator.
const eurosBig = (amount: string) =>
  `€${Number(amount).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// The base fee split for the segmented bar. Each non-zero part gets a colour slot (1 to 6) in list
// order, so a colour follows the line it belongs to; parts beyond the sixth share one neutral
// "Other" segment. The list under the bar is the legend and the table view.
type SplitPart = { key: string; label: string; cents: number; slot: number };

const splitParts = (breakdown: Summary["baseFeeBreakdown"]): SplitPart[] => {
  const raw = [
    ...breakdown.items.map((item, index) => ({
      key: `item-${index}`,
      label: item.label,
      cents: Math.round(Number(item.monthly) * 100),
    })),
    ...(breakdown.remainder
      ? [{ key: "remainder", label: breakdown.remainderLabel, cents: Math.round(Number(breakdown.remainder) * 100) }]
      : []),
  ];
  return raw
    .filter((part) => part.cents > 0)
    .map((part, index) => ({ ...part, slot: index < 6 ? index + 1 : 0 }));
};

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const periodStartLabel = (id: string) => {
  const [year, month, day] = id.split("-").map(Number);
  return `${day} ${MONTH_NAMES[month - 1]} ${year}`;
};

// Valid period starts for the billing day, from the launch month on, so a wrong date cannot be
// picked. A saved value outside the list is kept as an option.
const periodOptions = (billingDay: number | string, current: string | null) => {
  const day = Number(billingDay);
  const ids: string[] = [];
  if (Number.isInteger(day) && day >= 1 && day <= 28) {
    for (let index = 0; index < 72; index += 1) {
      const month = 2 + index; // March 2026 onward
      const year = 2026 + Math.floor(month / 12);
      ids.push(`${year}-${String((month % 12) + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
    }
  }
  if (current && !ids.includes(current)) {
    ids.push(current);
    ids.sort();
  }
  return [
    <option key="none" value="">
      Not set
    </option>,
    ...ids.map((id) => (
      <option key={id} value={id}>
        {periodStartLabel(id)}
      </option>
    )),
  ];
};

const money = (amount: string | null) =>
  amount === null || amount === ""
    ? ""
    : `€${Number(amount).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// One line per Pricing section, so the card reads as an overview and a section opens only to edit.
const pricingSummaries = (form: Pricing) => ({
  fee: `${money(form.baseFee)} per period, billing day ${form.billingDay}${
    form.billingStart ? `, since ${periodStartLabel(form.billingStart)}` : ""
  }${form.chargeMessages ? "" : ", message costs not added"}`,
  scheduled:
    form.nextBaseFee && form.nextBaseFeeFrom
      ? `${money(form.nextBaseFee)} from ${periodStartLabel(form.nextBaseFeeFrom)}`
      : "None",
  setup:
    form.setupPrice && form.setupMonthly && form.setupFrom
      ? `${money(form.setupPrice)}, ${money(form.setupMonthly)} a month, from ${periodStartLabel(form.setupFrom)}`
      : "Not set",
  prices: `Email €${form.email}, Telegram €${form.telegram}, WhatsApp €${form.whatsapp}`,
  emails: `${Number(form.emailFreeAllowance).toLocaleString("en-GB")} free per period${
    form.emailStartCount !== null ? `, ${form.emailStartCount} already counted` : ""
  }`,
  printout: form.documentIssuer || form.documentFooter ? "Set" : "Empty",
  covers: `${form.baseFeeItems.length} ${form.baseFeeItems.length === 1 ? "line" : "lines"}`,
});

const priceText = (channel: ChannelSummary) => {
  if (channel.unitPrices.length === 0) {
    return "no messages";
  }
  if (channel.unitPrices.length === 1) {
    return `${channel.billable} × ${euros(channel.unitPrices[0])}`;
  }
  return `${channel.billable} × mixed prices (${channel.unitPrices.map(euros).join(", ")})`;
};

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Lisbon",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(iso));

export default function AdminMessageUsage() {
  const [data, setData] = useState<Summary | null>(null);
  const [periodId, setPeriodId] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [form, setForm] = useState<Pricing | null>(null);
  const [saving, setSaving] = useState(false);
  const [formMessage, setFormMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetMessage, setResetMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const resetTextRef = useRef<HTMLParagraphElement>(null);
  const [note, setNote] = useState("");
  const [extraLabel, setExtraLabel] = useState("");
  const [extraAmount, setExtraAmount] = useState("");
  const [extraNote, setExtraNote] = useState("");
  const [extraBusy, setExtraBusy] = useState(false);
  const [extraMessage, setExtraMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [paying, setPaying] = useState(false);
  const [payMessage, setPayMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async (period: string) => {
    setLoadError(false);
    try {
      const query = period ? `?period=${encodeURIComponent(period)}` : "";
      const response = await fetch(`/api/admin/message-usage${query}`, { cache: "no-store" });
      const json = (await response.json()) as { data?: Summary };
      if (!response.ok || !json.data) {
        throw new Error("load failed");
      }
      setData(json.data);
      setPayMessage(null);
      setPeriodId(json.data.period.id);
      setForm((current) => current ?? json.data!.pricing);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    void load("");
  }, [load]);

  const updateItem = (index: number, change: Partial<BaseFeeItem>) => {
    setForm((current) =>
      current
        ? {
            ...current,
            baseFeeItems: current.baseFeeItems.map((item, i) => (i === index ? { ...item, ...change } : item)),
          }
        : current,
    );
  };

  const savePricing = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form || saving) {
      return;
    }
    setSaving(true);
    setFormMessage(null);
    try {
      const response = await fetch("/api/admin/message-usage/pricing", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, billingDay: Number(form.billingDay) }),
      });
      const json = (await response.json().catch(() => ({}))) as { data?: Pricing; error?: string };
      if (!response.ok || !json.data) {
        setFormMessage({ ok: false, text: json.error ?? "Could not save the pricing." });
        return;
      }
      setForm(json.data);
      setFormMessage({ ok: true, text: "Pricing saved." });
      await load(periodId);
    } catch {
      setFormMessage({ ok: false, text: "Could not save the pricing." });
    } finally {
      setSaving(false);
    }
  };

  const changeExtra = async (method: "POST" | "DELETE", body: Record<string, string>, okText: string) => {
    if (!data || extraBusy) {
      return false;
    }
    setExtraBusy(true);
    setExtraMessage(null);
    try {
      const response = await fetch("/api/admin/message-usage/extra-charges", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ period: data.period.id, ...body }),
      });
      const json = (await response.json().catch(() => ({}))) as { data?: Summary; error?: string };
      if (!response.ok || !json.data) {
        setExtraMessage({ ok: false, text: json.error ?? "Could not save the extra charge." });
        return false;
      }
      setData(json.data);
      setExtraMessage({ ok: true, text: okText });
      return true;
    } catch {
      setExtraMessage({ ok: false, text: "Could not save the extra charge." });
      return false;
    } finally {
      setExtraBusy(false);
    }
  };

  const addExtra = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const saved = await changeExtra(
      "POST",
      { label: extraLabel, amount: extraAmount, note: extraNote },
      "Extra charge added.",
    );
    if (saved) {
      setExtraLabel("");
      setExtraAmount("");
      setExtraNote("");
    }
  };

  const setPaid = async (paid: boolean) => {
    if (!data || paying) {
      return;
    }
    setPaying(true);
    setPayMessage(null);
    try {
      const response = await fetch("/api/admin/message-usage/invoices", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ period: data.period.id, paid, note }),
      });
      const json = (await response.json().catch(() => ({}))) as { data?: Summary; error?: string };
      if (!response.ok || !json.data) {
        setPayMessage({ ok: false, text: json.error ?? "Could not save the payment status." });
        return;
      }
      setData(json.data);
      setNote("");
      setPayMessage({ ok: true, text: paid ? "Marked as paid." : "Marked as unpaid." });
    } catch {
      setPayMessage({ ok: false, text: "Could not save the payment status." });
    } finally {
      setPaying(false);
    }
  };

  // Focus the warning text when the confirmation opens so it is announced and reachable.
  useEffect(() => {
    if (confirmingReset) {
      resetTextRef.current?.focus();
    }
  }, [confirmingReset]);

  const resetUsage = async () => {
    if (resetting) {
      return;
    }
    setResetting(true);
    setResetMessage(null);
    try {
      const response = await fetch("/api/admin/message-usage", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      const json = (await response.json().catch(() => ({}))) as {
        data?: { deleted: number };
        error?: string;
      };
      if (!response.ok || !json.data) {
        setResetMessage({ ok: false, text: json.error ?? "Could not reset usage." });
        return;
      }
      setConfirmingReset(false);
      setResetMessage({ ok: true, text: `Usage reset. ${json.data.deleted} records deleted.` });
      await load("");
    } catch {
      setResetMessage({ ok: false, text: "Could not reset usage." });
    } finally {
      setResetting(false);
    }
  };

  if (loadError) {
    return (
      <section className="card admin-usage-card" aria-live="polite">
        <h3>Usage</h3>
        <p className="admin-usage-note">Could not load the usage.</p>
        <button type="button" className="btn btn-secondary" onClick={() => void load(periodId)}>
          Try again
        </button>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="card admin-usage-card" aria-busy="true">
        <h3>Usage</h3>
        <p className="admin-usage-note">Loading…</p>
      </section>
    );
  }

  const isDeveloper = data.role === "developer";
  const split = splitParts(data.baseFeeBreakdown);
  // Only read inside the developer form, where `form` is set.
  const sums = (form ? pricingSummaries(form) : {}) as ReturnType<typeof pricingSummaries>;
  const isCurrent = data.periods[0]?.id === data.period.id;
  const noData = data.channels.every((channel) => channel.billable === 0 && channel.tests === 0);

  return (
    <div className="admin-usage">
      <header className="admin-usage-head">
        <h2>Usage</h2>
        <p className="admin-usage-note">
          Messages the platform sent for the restaurant, and what is added to the monthly invoice.
          {data.firstRecordedAt
            ? ` Counting started on ${formatDate(data.firstRecordedAt)}; earlier messages were not counted.`
            : " Counting starts with the next message that is sent."}
        </p>
        {data.outstanding.periods.length > 0 ? (
          <p className="admin-usage-owed" role="status">
            <strong>Still owed from earlier periods: {euros(data.outstanding.total)}</strong>
            {" "}({data.outstanding.periods.map((p) => `${p.label}: ${euros(p.total)}`).join("; ")}).
          </p>
        ) : null}
        <div className="admin-usage-period">
          <label htmlFor="usage-period">Billing period</label>
          <select
            id="usage-period"
            value={periodId}
            onChange={(event) => void load(event.target.value)}
          >
            {data.periods.map((period, index) => (
              <option key={period.id} value={period.id}>
                {period.label} ({index === 0 && period.status === "open" ? "current" : STATUS_LABEL[period.status]})
              </option>
            ))}
          </select>
        </div>
      </header>

      <section className="card admin-usage-card admin-usage-printable" aria-labelledby="usage-invoice">
        <div className="admin-usage-print-only">
          {data.pricing.documentIssuer ? (
            <p className="admin-usage-print-issuer">{data.pricing.documentIssuer}</p>
          ) : null}
          <p className="admin-usage-print-date">Printed {new Date().toLocaleDateString("en-GB")}</p>
        </div>
        <div className="admin-usage-card-head">
          <h3 id="usage-invoice">Monthly summary, {data.period.label}</h3>
          <button
            type="button"
            className="btn btn-secondary admin-usage-noprint"
            onClick={() => window.print()}
          >
            Print or save as PDF
          </button>
        </div>
        <table className="admin-usage-table admin-usage-invoice">
          <tbody>
            <tr>
              <th scope="row">Base platform fee</th>
              <td />
              <td className="admin-usage-amount">{euros(data.baseFee)}</td>
            </tr>
            {data.extraCharges.map((extra) => (
              <tr key={extra.id}>
                <th scope="row">{extra.label}</th>
                <td className="admin-usage-detail">{extra.note ?? ""}</td>
                <td className="admin-usage-amount">{euros(extra.amount)}</td>
              </tr>
            ))}
            {data.channels
              .filter((channel) => channel.billable > 0)
              .map((channel) => (
              <tr key={channel.channel}>
                <th scope="row">{CHANNEL_LABEL[channel.channel]}</th>
                <td className="admin-usage-detail">
                  {priceText(channel)}
                  {channel.free > 0 ? `, ${channel.free} free` : ""}
                  {!data.charged && channel.billable > 0 ? ", not charged" : ""}
                </td>
                <td className="admin-usage-amount">{data.charged ? euros(channel.cost) : "–"}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <td />
              <td className="admin-usage-amount admin-usage-total">{euros(data.total)}</td>
            </tr>
          </tfoot>
        </table>
        <details className="admin-usage-covers" open>
          <summary>What the base fee covers</summary>
          {(() => {
            const parts = split;
            const total = parts.reduce((sum, part) => sum + part.cents, 0);
            const otherCents = parts.filter((part) => part.slot === 0).reduce((sum, part) => sum + part.cents, 0);
            const segments = [
              ...parts.filter((part) => part.slot > 0),
              ...(otherCents > 0 ? [{ key: "other", label: "Other", cents: otherCents, slot: 0 }] : []),
            ];
            const share = (cents: number) => `${Math.round((cents / total) * 100)}%`;
            const text = segments
              .map((part) => `${part.label} ${euros((part.cents / 100).toFixed(2))}, ${share(part.cents)}`)
              .join("; ");
            return total > 0 ? (
              <div className="admin-usage-split" role="img" aria-label={`Base fee split per month: ${text}`}>
                {segments.map((part) => (
                  <span
                    key={part.key}
                    className="admin-usage-split-seg"
                    data-slot={part.slot}
                    style={{ flexGrow: part.cents }}
                    title={`${part.label}: ${euros((part.cents / 100).toFixed(2))} (${share(part.cents)})`}
                  />
                ))}
              </div>
            ) : null;
          })()}
          <ul>
            {data.baseFeeBreakdown.items.map((item, index) => (
              <li key={`item-${index}`}>
                <span className="admin-usage-covers-line">
                  <strong>
                    <span
                      className="admin-usage-swatch"
                      data-slot={split.find((part) => part.key === `item-${index}`)?.slot ?? "none"}
                      aria-hidden="true"
                    />
                    {item.label}
                  </strong>
                  <span className="admin-usage-amount">{euros(item.monthly)}</span>
                  <span className="admin-usage-unit">per month</span>
                </span>
                <span className="admin-usage-note">
                  {item.description}
                  {item.per === "year" ? ` (${euros(item.amount)} per year)` : ""}
                </span>
              </li>
            ))}
            {data.baseFeeBreakdown.remainder ? (
              <li>
                <span className="admin-usage-covers-line">
                  <strong>
                    <span
                      className="admin-usage-swatch"
                      data-slot={split.find((part) => part.key === "remainder")?.slot ?? "none"}
                      aria-hidden="true"
                    />
                    {data.baseFeeBreakdown.remainderLabel}
                  </strong>
                  <span className="admin-usage-amount">
                    {euros(data.baseFeeBreakdown.remainder)}
                  </span>
                  <span className="admin-usage-unit">per month</span>
                </span>
                <span className="admin-usage-note">{data.baseFeeBreakdown.remainderDescription}</span>
              </li>
            ) : null}
          </ul>
        </details>
        {data.upcomingFee ? (
          <p className="admin-usage-note">
            From {data.upcomingFee.fromLabel} the base platform fee is {euros(data.upcomingFee.baseFee)}.
          </p>
        ) : null}
        <p className="admin-usage-note">
          Test messages are never charged.
          {isCurrent ? " This period is still running." : ""}
          {!data.charged ? " Message costs are not added to the total." : ""}
        </p>
        <div className="admin-usage-pay">
          <p className="admin-usage-status" data-status={data.invoice.status}>
            {data.invoice.status === "paid"
              ? `Paid on ${formatDate(data.invoice.paidAt as string)}: ${euros(data.invoice.amount)}${
                  data.invoice.note ? `. Note: ${data.invoice.note}` : ""
                }`
              : data.invoice.status === "unpaid"
                ? `Unpaid: ${euros(data.invoice.amount)} to pay`
                : "In progress. It can be marked paid once the period has ended."}
          </p>
          {isDeveloper && data.invoice.status !== "open" ? (
            <div className="admin-usage-actions admin-usage-noprint">
              {data.invoice.status === "unpaid" ? (
                <>
                  <label className="admin-usage-note-field">
                    Note (optional)
                    <input
                      value={note}
                      maxLength={200}
                      onChange={(event) => setNote(event.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={paying}
                    aria-busy={paying}
                    onClick={() => void setPaid(true)}
                  >
                    {paying ? "Saving…" : "Mark as paid"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={paying}
                  aria-busy={paying}
                  onClick={() => void setPaid(false)}
                >
                  {paying ? "Saving…" : "Mark as unpaid"}
                </button>
              )}
            </div>
          ) : null}
          {payMessage ? (
            <p
              className={`${payMessage.ok ? "admin-usage-ok" : "admin-nc-error"} admin-usage-noprint`}
              role={payMessage.ok ? "status" : "alert"}
            >
              {payMessage.text}
            </p>
          ) : null}
        </div>
        {data.pricing.documentFooter ? (
          <p className="admin-usage-print-only admin-usage-print-footer">{data.pricing.documentFooter}</p>
        ) : null}
      </section>

      {isDeveloper ? (
        <section className="card admin-usage-card" aria-labelledby="usage-extra">
          <h3 id="usage-extra">Extra charges, {data.period.label}</h3>
          <p className="admin-usage-note">
            One-off charges for this period, for example a new feature. They are added to the total and
            the owner sees them as a line on the invoice.
            {data.invoice.status === "paid" ? " This period is marked paid, so mark it unpaid first to change them." : ""}
          </p>
          {data.extraCharges.length ? (
            <ul className="admin-usage-extra-list">
              {data.extraCharges.map((extra) => (
                <li key={extra.id}>
                  <span>
                    {extra.label} <span className="admin-usage-amount">{euros(extra.amount)}</span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={extraBusy || data.invoice.status === "paid"}
                    aria-label={`Remove ${extra.label}`}
                    onClick={() => void changeExtra("DELETE", { id: extra.id }, "Extra charge removed.")}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <form className="admin-usage-form" onSubmit={addExtra}>
            <label>
              Name
              <input
                value={extraLabel}
                maxLength={60}
                onChange={(event) => setExtraLabel(event.target.value)}
                required
              />
            </label>
            <label>
              Amount (€)
              <input
                inputMode="decimal"
                value={extraAmount}
                onChange={(event) => setExtraAmount(event.target.value)}
                required
              />
            </label>
            <label>
              Note (optional)
              <input value={extraNote} maxLength={140} onChange={(event) => setExtraNote(event.target.value)} />
            </label>
            <div className="admin-usage-actions">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={extraBusy || data.invoice.status === "paid"}
                aria-busy={extraBusy}
              >
                {extraBusy ? "Saving…" : "Add extra charge"}
              </button>
              {extraMessage ? (
                <p
                  className={extraMessage.ok ? "admin-usage-ok" : "admin-nc-error"}
                  role={extraMessage.ok ? "status" : "alert"}
                >
                  {extraMessage.text}
                </p>
              ) : null}
            </div>
          </form>
        </section>
      ) : null}

      {data.setup ? (
        <section className="card admin-usage-card" aria-labelledby="usage-setup">
          <h3 id="usage-setup">Platform setup balance</h3>
          <p className="admin-usage-setup-left">
            <strong>{eurosBig(data.setup.remaining)}</strong> left of {eurosBig(data.setup.price)}
          </p>
          <div
            className="admin-usage-progress"
            role="progressbar"
            aria-label="Setup paid off"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={data.setup.percent}
            aria-valuetext={`${eurosBig(data.setup.paid)} of ${eurosBig(data.setup.price)} paid`}
          >
            <span style={{ width: `${data.setup.percent}%` }} />
          </div>
          <p className="admin-usage-note">
            {data.setup.done
              ? `Paid off. Counted from ${data.setup.fromLabel}.`
              : `${eurosBig(data.setup.paid)} paid so far. ${eurosBig(data.setup.monthly)} of each month's fee goes toward it, counted from ${data.setup.fromLabel}. Paid off by ${data.setup.paidOffByLabel}.`}
          </p>
          <p className="admin-usage-note">
            The balance goes down when a month’s fee is marked paid. It is part of the base fee, not an
            extra charge.
          </p>
        </section>
      ) : null}

      <section className="card admin-usage-card" aria-labelledby="usage-sent">
        <h3 id="usage-sent">Messages sent</h3>
        {noData ? <p className="admin-usage-note">No messages were recorded in this period.</p> : null}
        <div className="admin-usage-scroll">
          <table className="admin-usage-table">
            <thead>
              <tr>
                <th scope="col">Channel</th>
                <th scope="col" className="admin-usage-num">Guest: received</th>
                <th scope="col" className="admin-usage-num">Guest: confirmed</th>
                <th scope="col" className="admin-usage-num">Staff alerts</th>
                <th scope="col" className="admin-usage-num">Charged</th>
                <th scope="col" className="admin-usage-num">Tests</th>
              </tr>
            </thead>
            <tbody>
              {data.channels.map((channel) => (
                <tr key={channel.channel}>
                  <th scope="row">
                    {CHANNEL_LABEL[channel.channel]}
                    {!channel.configured ? <span className="admin-usage-flag"> not set up</span> : null}
                  </th>
                  <td className="admin-usage-num">{channel.kinds.guest_request}</td>
                  <td className="admin-usage-num">{channel.kinds.guest_confirmed}</td>
                  <td className="admin-usage-num">{channel.kinds.staff_alert}</td>
                  <td className="admin-usage-num">{channel.billable}</td>
                  <td className="admin-usage-num">{channel.tests}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.pricing.emailFreeAllowance > 0 ? (
          <p className="admin-usage-note">
            {(() => {
              const email = data.channels.find((channel) => channel.channel === "email");
              return ((email?.free ?? 0) + (email?.before ?? 0)).toLocaleString("en-GB");
            })()}{" "}of{" "}
            {data.pricing.emailFreeAllowance.toLocaleString("en-GB")} free emails used in this period. Only
            emails beyond that are charged. This is the platform’s own count; the Resend dashboard shows the
            official one.
          </p>
        ) : null}
        <p className="admin-usage-note">
          A staff email to several addresses counts once per address. Only messages that were really
          sent are counted. Tests are the “Send test” buttons and any booking made under the name
          “Test”; they are never charged.
        </p>
      </section>

      {isDeveloper && form ? (
        <section className="card admin-usage-card" aria-labelledby="usage-pricing">
          <h3 id="usage-pricing">Pricing</h3>
          <p className="admin-usage-note">
            Only you can see this form. Everything is saved together with the button at the bottom.
          </p>
          <form className="admin-usage-form" onSubmit={savePricing} noValidate>
            <details className="admin-usage-group">
              <summary>
                <strong>Fee and billing</strong>
                <span className="admin-usage-group-value">{sums.fee}</span>
              </summary>
              <p className="admin-usage-note">The monthly base fee and the billing period. They apply to every period as saved.</p>
              <div className="admin-usage-group-grid">
                <label>
                  Base fee per period (€)
                  <input
                    inputMode="decimal"
                    value={form.baseFee}
                    onChange={(event) => setForm({ ...form, baseFee: event.target.value })}
                    required
                  />
                </label>
                <label>
                  Billing day (1 to 28)
                  <input
                    inputMode="numeric"
                    value={String(form.billingDay)}
                    onChange={(event) =>
                      setForm({ ...form, billingDay: event.target.value as unknown as number })
                    }
                    required
                  />
                </label>
                <label>
                  Billing began with period starting
                  <select
                    value={form.billingStart ?? ""}
                    onChange={(event) => setForm({ ...form, billingStart: event.target.value || null })}
                  >
                    {periodOptions(form.billingDay, form.billingStart)}
                  </select>
                </label>
                <label className="ios-switch-field admin-usage-switch">
                  <input
                    className="ios-switch-input"
                    type="checkbox"
                    checked={form.chargeMessages}
                    onChange={(event) => setForm({ ...form, chargeMessages: event.target.checked })}
                  />
                  <span className="ios-switch" aria-hidden="true" />
                  <span>Add message costs to the total</span>
                </label>
              </div>
            </details>
            <details className="admin-usage-group">
              <summary>
                <strong>Scheduled fee change</strong>
                <span className="admin-usage-group-value">{sums.scheduled}</span>
              </summary>
              <p className="admin-usage-note">Optional. From the chosen period start the fee changes; earlier periods keep their fee.</p>
              <div className="admin-usage-group-grid">
                <label>
                  New base fee (€, optional)
                  <input
                    inputMode="decimal"
                    value={form.nextBaseFee ?? ""}
                    onChange={(event) => setForm({ ...form, nextBaseFee: event.target.value || null })}
                  />
                </label>
                <label>
                  New fee applies from period starting
                  <select
                    value={form.nextBaseFeeFrom ?? ""}
                    onChange={(event) => setForm({ ...form, nextBaseFeeFrom: event.target.value || null })}
                  >
                    {periodOptions(form.billingDay, form.nextBaseFeeFrom)}
                  </select>
                </label>
              </div>
            </details>
            <details className="admin-usage-group">
              <summary>
                <strong>Platform setup</strong>
                <span className="admin-usage-group-value">{sums.setup}</span>
              </summary>
              <p className="admin-usage-note">Optional. The one-off setup price paid off through the monthly fee. The balance goes down when a month is marked paid.</p>
              <div className="admin-usage-group-grid">
                <label>
                  Setup price (€, optional)
                  <input
                    inputMode="decimal"
                    value={form.setupPrice ?? ""}
                    onChange={(event) => setForm({ ...form, setupPrice: event.target.value || null })}
                  />
                </label>
                <label>
                  Monthly part of the fee (€)
                  <input
                    inputMode="decimal"
                    value={form.setupMonthly ?? ""}
                    onChange={(event) => setForm({ ...form, setupMonthly: event.target.value || null })}
                  />
                </label>
                <label>
                  Setup counts from period starting
                  <select
                    value={form.setupFrom ?? ""}
                    onChange={(event) => setForm({ ...form, setupFrom: event.target.value || null })}
                  >
                    {periodOptions(form.billingDay, form.setupFrom)}
                  </select>
                </label>
              </div>
            </details>
            <details className="admin-usage-group">
              <summary>
                <strong>Message prices</strong>
                <span className="admin-usage-group-value">{sums.prices}</span>
              </summary>
              <p className="admin-usage-note">A new price applies to messages sent from now on; messages already sent keep their price.</p>
              <div className="admin-usage-group-grid">
                {(["email", "telegram", "whatsapp"] as Channel[]).map((channel) => (
                  <label key={channel}>
                    {CHANNEL_LABEL[channel]} price per message (€)
                    <input
                      inputMode="decimal"
                      value={form[channel]}
                      onChange={(event) => setForm({ ...form, [channel]: event.target.value })}
                      required
                    />
                  </label>
                ))}
              </div>
            </details>
            <details className="admin-usage-group">
              <summary>
                <strong>Free emails</strong>
                <span className="admin-usage-group-value">{sums.emails}</span>
              </summary>
              <p className="admin-usage-note">Emails up to the allowance in each period are not charged. The starting count records emails sent before tracking began.</p>
              <div className="admin-usage-group-grid">
                <label>
                  Free emails per period
                  <input
                    inputMode="numeric"
                    value={String(form.emailFreeAllowance)}
                    onChange={(event) =>
                      setForm({ ...form, emailFreeAllowance: event.target.value as unknown as number })
                    }
                    required
                  />
                </label>
                <label>
                  Emails already sent before tracking
                  <input
                    inputMode="numeric"
                    value={form.emailStartCount === null ? "" : String(form.emailStartCount)}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        emailStartCount: event.target.value === "" ? null : (event.target.value as unknown as number),
                      })
                    }
                  />
                </label>
                <label>
                  Those emails belong to the period starting
                  <select
                    value={form.emailStartPeriod ?? ""}
                    onChange={(event) => setForm({ ...form, emailStartPeriod: event.target.value || null })}
                  >
                    {periodOptions(form.billingDay, form.emailStartPeriod)}
                  </select>
                </label>
              </div>
            </details>
            <details className="admin-usage-group">
              <summary>
                <strong>Printout</strong>
                <span className="admin-usage-group-value">{sums.printout}</span>
              </summary>
              <p className="admin-usage-note">Optional texts on the printed monthly summary. Left empty, nothing extra is printed.</p>
              <div className="admin-usage-group-grid">
                <label>
                  Name on the printout (optional)
                  <input
                    value={form.documentIssuer ?? ""}
                    maxLength={80}
                    onChange={(event) => setForm({ ...form, documentIssuer: event.target.value })}
                  />
                </label>
                <label>
                  Footer note on the printout (optional)
                  <input
                    value={form.documentFooter ?? ""}
                    maxLength={200}
                    onChange={(event) => setForm({ ...form, documentFooter: event.target.value })}
                  />
                </label>
              </div>
            </details>
            <details className="admin-usage-group admin-usage-items-group">
              <summary>
                <strong>What the base fee covers</strong>
                <span className="admin-usage-group-value">{sums.covers}</span>
              </summary>
              <div className="admin-usage-items">
              {form.baseFeeItems.map((item, index) => (
                <div className="admin-usage-item" key={index}>
                  <label>
                    Name
                    <input
                      value={item.label}
                      maxLength={60}
                      onChange={(event) => updateItem(index, { label: event.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Amount (€)
                    <input
                      inputMode="decimal"
                      value={item.amount}
                      onChange={(event) => updateItem(index, { amount: event.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Paid
                    <select
                      value={item.per}
                      onChange={(event) =>
                        updateItem(index, { per: event.target.value as "month" | "year" })
                      }
                    >
                      <option value="month">per month</option>
                      <option value="year">per year</option>
                    </select>
                  </label>
                  <label className="admin-usage-item-wide">
                    What it is for
                    <input
                      value={item.description}
                      maxLength={140}
                      onChange={(event) => updateItem(index, { description: event.target.value })}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() =>
                      setForm({ ...form, baseFeeItems: form.baseFeeItems.filter((_, i) => i !== index) })
                    }
                  >
                    Remove {item.label || "line"}
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="btn btn-secondary"
                disabled={form.baseFeeItems.length >= 8}
                onClick={() =>
                  setForm({
                    ...form,
                    baseFeeItems: [
                      ...form.baseFeeItems,
                      { label: "", amount: "0.00", per: "month", description: "" },
                    ],
                  })
                }
              >
                Add a line
              </button>
              </div>
            </details>
            <div className="admin-usage-actions">
              <button type="submit" className="btn btn-primary" disabled={saving} aria-busy={saving}>
                {saving ? "Saving…" : "Save pricing"}
              </button>
              {formMessage ? (
                <p
                  className={formMessage.ok ? "admin-usage-ok" : "admin-nc-error"}
                  role={formMessage.ok ? "status" : "alert"}
                >
                  {formMessage.text}
                </p>
              ) : null}
            </div>
          </form>
        </section>
      ) : null}

      {isDeveloper ? (
        <section className="card admin-usage-card" aria-labelledby="usage-reset">
          <h3 id="usage-reset">Reset usage</h3>
          <p className="admin-usage-note">
            Deletes every recorded message in every period, for example after testing, so the
            restaurant starts from zero. Prices, base fee, billing day and paid marks stay as they
            are.
          </p>
          {confirmingReset ? (
            <div className="admin-usage-confirm" role="alertdialog" aria-labelledby="usage-reset-text">
              <p id="usage-reset-text" ref={resetTextRef} tabIndex={-1}>
                Delete all {data.totalRecords} recorded messages, from every period? This cannot be
                undone.
              </p>
              <div className="admin-usage-actions">
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={resetting}
                  aria-busy={resetting}
                  onClick={() => void resetUsage()}
                >
                  {resetting ? "Deleting…" : "Delete all usage records"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={resetting}
                  onClick={() => setConfirmingReset(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="admin-usage-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setResetMessage(null);
                  setConfirmingReset(true);
                }}
              >
                Reset usage…
              </button>
            </div>
          )}
          {resetMessage ? (
            <p
              className={resetMessage.ok ? "admin-usage-ok" : "admin-nc-error"}
              role={resetMessage.ok ? "status" : "alert"}
            >
              {resetMessage.text}
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
