"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { closureOn, lisbonToday, nextOpenDay, type PublicClosure } from "@/lib/closure-rules";
import { formatDay } from "@/lib/closure-format";
import { computeIsOpenNow } from "@/lib/working-hours-open-now";
import type { WorkingHoursRecord } from "@/lib/working-hours-store";

type Props = {
  initialOpen: boolean;
  initialSchedule: WorkingHoursRecord[];
  initialClosures: PublicClosure[];
  openLabel: string;
  closedLabel: string;
};

export default function HomeOpenStatus({
  initialOpen,
  initialSchedule,
  initialClosures,
  openLabel,
  closedLabel,
}: Props) {
  const locale = useLocale();
  const t = useTranslations("Closures");
  const [state, setState] = useState({
    open: initialOpen,
    schedule: initialSchedule,
    closures: initialClosures,
  });

  useEffect(() => {
    let canceled = false;

    const run = async () => {
      try {
        const [hours, closed] = await Promise.all([
          fetch("/api/working-hours", { cache: "no-store" }),
          fetch("/api/closures", { cache: "no-store" }),
        ]);
        if (!hours.ok || !closed.ok) {
          return;
        }
        const schedule = ((await hours.json()) as { data?: WorkingHoursRecord[] }).data;
        const closures = ((await closed.json()) as { data?: PublicClosure[] }).data;
        if (canceled || !schedule || !closures) {
          return;
        }
        setState({ open: computeIsOpenNow(schedule, closures), schedule, closures });
      } catch {
        /* keep SSR / previous value */
      }
    };

    void run();

    return () => {
      canceled = true;
    };
  }, []);

  const current = closureOn(state.closures, lisbonToday());
  const backOn = current
    ? nextOpenDay(
        current.endDate,
        state.closures,
        state.schedule.filter((day) => day.isClosed).map((day) => day.weekday),
      )
    : null;

  return (
    <p className={`home-open-status ${state.open ? "open" : "closed"}`}>
      <span className="home-open-status-dot" aria-hidden="true" />
      {backOn ? t("statusBackOn", { date: formatDay(backOn, locale) }) : state.open ? openLabel : closedLabel}
    </p>
  );
}
