"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type {
  ConfirmKind,
  ConfirmState,
  ConfirmSummary,
} from "@/lib/reservation-confirm-flow";

type Props = {
  kind: ConfirmKind;
  token: string;
  initialState: ConfirmState;
  initialSummary?: ConfirmSummary;
};

// Message keys (ConfirmPage namespace) for each state.
const copyKeys = {
  review: ["reviewTitle", "reviewBody"],
  confirmed: ["confirmedTitle", "confirmedBody"],
  already_confirmed: ["alreadyConfirmedTitle", "alreadyConfirmedBody"],
  invalid: ["invalidTitle", "invalidBody"],
  not_found: ["notFoundTitle", "notFoundBody"],
  cancelled: ["cancelledTitle", "cancelledBody"],
  no_show: ["noShowTitle", "noShowBody"],
  archived: ["archivedTitle", "archivedBody"],
  error: ["errorTitle", "errorBody"],
} as const;

const formatDate = (date: string, locale: string): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) {
    return date;
  }
  const parsed = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(parsed.getTime())) {
    return date;
  }
  return new Intl.DateTimeFormat(locale === "pt" ? "pt-PT" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
};

export default function ConfirmReservation({ kind, token, initialState, initialSummary }: Props) {
  const t = useTranslations("ConfirmPage");
  const locale = useLocale();
  const [state, setState] = useState<ConfirmState>(initialState);
  const [summary, setSummary] = useState<ConfirmSummary | undefined>(initialSummary);
  const [pending, setPending] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // Move focus to the new heading after a state change so the result is announced.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [state]);

  const confirm = async () => {
    if (pending) {
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/reservation-confirmation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, token }),
      });
      const data = (await response.json()) as { state?: ConfirmState; summary?: ConfirmSummary };
      setState(data.state ?? "error");
      if (data.summary) {
        setSummary(data.summary);
      }
    } catch {
      setState("error");
    } finally {
      setPending(false);
    }
  };

  const [titleKey, bodyKey] = copyKeys[state];
  const canConfirm = state === "review" || state === "error";
  const showAdmin = state !== "review" && state !== "error";
  const isSuccess = state === "confirmed";

  const details = summary ? (
    <dl className="confirm-details">
      <div>
        <dt>{t("labels.name")}</dt>
        <dd>{summary.name}</dd>
      </div>
      <div>
        <dt>{t("labels.date")}</dt>
        <dd>{formatDate(summary.date, locale)}</dd>
      </div>
      <div>
        <dt>{t("labels.time")}</dt>
        <dd>{summary.time}</dd>
      </div>
      <div>
        <dt>{t("labels.guests")}</dt>
        <dd>{summary.guests}</dd>
      </div>
      <div>
        <dt>{t("labels.phone")}</dt>
        <dd>
          <a href={`tel:${summary.phone.replace(/[^\d+]/g, "")}`}>{summary.phone}</a>
        </dd>
      </div>
      <div>
        <dt>{t("labels.email")}</dt>
        <dd>{summary.hasEmail ? t("emailYes") : <strong>{t("emailNo")}</strong>}</dd>
      </div>
      <div>
        <dt>{t("labels.notes")}</dt>
        <dd>{summary.notes || "-"}</dd>
      </div>
    </dl>
  ) : null;

  const actions = (
    <div className="confirm-actions">
      {canConfirm ? (
        <button
          type="button"
          className="btn btn-primary"
          onClick={confirm}
          disabled={pending}
          aria-busy={pending}
        >
          {pending ? t("confirming") : state === "error" ? t("tryAgain") : t("confirmButton")}
        </button>
      ) : null}
      {showAdmin ? (
        <Link
          className={isSuccess ? "btn btn-secondary" : "btn btn-primary"}
          href="/admin"
          prefetch={false}
        >
          {t("openAdmin")}
        </Link>
      ) : null}
    </div>
  );

  return (
    <div aria-live="polite">
      {isSuccess ? (
        <section className="status-band full-bleed" aria-labelledby="confirm-title">
          <div className="status-inner">
            <Image
              className="status-mascot"
              src="/mascot_logo.webp"
              alt=""
              width={112}
              height={112}
              priority
            />
            <h1 id="confirm-title" ref={headingRef} tabIndex={-1}>
              {t(titleKey)}
            </h1>
            <p>{t(bodyKey)}</p>
            {details}
            {actions}
          </div>
        </section>
      ) : (
        <section className="confirm-card" aria-labelledby="confirm-title">
          <h1 id="confirm-title" ref={headingRef} tabIndex={-1}>
            {t(titleKey)}
          </h1>
          <p>{t(bodyKey)}</p>
          {details}
          {actions}
        </section>
      )}
    </div>
  );
}
