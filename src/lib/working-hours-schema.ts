import type { WorkingHoursRecord } from "@/lib/working-hours-store";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

type OpeningHoursSpecification = {
  "@type": "OpeningHoursSpecification";
  dayOfWeek: string;
  opens: string;
  closes: string;
};

/**
 * schema.org opening hours for the Restaurant JSON-LD: one entry per service
 * (lunch, dinner) of each open day. Closed days and half-filled services are skipped.
 */
export function buildOpeningHoursSpecification(
  schedule: WorkingHoursRecord[],
): OpeningHoursSpecification[] {
  const entries: OpeningHoursSpecification[] = [];

  for (const day of schedule) {
    if (day.isClosed) continue;
    const dayOfWeek = DAY_NAMES[day.weekday];
    if (!dayOfWeek) continue;

    const services: [string | null, string | null][] = [
      [day.lunchOpen, day.lunchClose],
      [day.dinnerOpen, day.dinnerClose],
    ];
    for (const [opens, closes] of services) {
      if (opens && closes) {
        entries.push({ "@type": "OpeningHoursSpecification", dayOfWeek, opens, closes });
      }
    }
  }

  return entries;
}

/** Whole-day closures, in the form search engines read: 00:00 to 00:00 means closed. */
export function buildSpecialOpeningHoursSpecification(closures: readonly { startDate: string; endDate: string }[]) {
  return closures.map((closure) => ({
    "@type": "OpeningHoursSpecification" as const,
    validFrom: closure.startDate,
    validThrough: closure.endDate,
    opens: "00:00",
    closes: "00:00",
  }));
}
