import { describe, expect, it } from "vitest";
import { buildOpeningHoursSpecification, buildSpecialOpeningHoursSpecification } from "@/lib/working-hours-schema";
import type { WorkingHoursRecord } from "@/lib/working-hours-store";

const day = (overrides: Partial<WorkingHoursRecord>): WorkingHoursRecord => ({
  id: "x",
  weekday: 1,
  isClosed: false,
  lunchOpen: "12:00",
  lunchClose: "15:00",
  dinnerOpen: "18:00",
  dinnerClose: "22:00",
  ...overrides,
});

describe("buildOpeningHoursSpecification", () => {
  it("returns nothing for an empty schedule", () => {
    expect(buildOpeningHoursSpecification([])).toEqual([]);
  });

  it("emits one entry per service of an open day", () => {
    expect(buildOpeningHoursSpecification([day({ weekday: 1 })])).toEqual([
      { "@type": "OpeningHoursSpecification", dayOfWeek: "Monday", opens: "12:00", closes: "15:00" },
      { "@type": "OpeningHoursSpecification", dayOfWeek: "Monday", opens: "18:00", closes: "22:00" },
    ]);
  });

  it("names Sunday for weekday 0 and Saturday for weekday 6", () => {
    const names = buildOpeningHoursSpecification([day({ weekday: 0 }), day({ weekday: 6 })]).map((e) => e.dayOfWeek);
    expect(names).toEqual(["Sunday", "Sunday", "Saturday", "Saturday"]);
  });

  it("skips closed days", () => {
    expect(buildOpeningHoursSpecification([day({ isClosed: true })])).toEqual([]);
  });

  it("skips half-filled and missing services", () => {
    const result = buildOpeningHoursSpecification([
      day({ lunchOpen: "12:00", lunchClose: null, dinnerOpen: null, dinnerClose: null }),
      day({ weekday: 2, lunchOpen: null, lunchClose: null }),
    ]);
    expect(result).toEqual([
      { "@type": "OpeningHoursSpecification", dayOfWeek: "Tuesday", opens: "18:00", closes: "22:00" },
    ]);
  });

  it("skips a weekday outside 0 to 6", () => {
    expect(buildOpeningHoursSpecification([day({ weekday: 7 })])).toEqual([]);
  });
});

describe("buildSpecialOpeningHoursSpecification", () => {
  it("marks each closure as closed for its dates", () => {
    expect(buildSpecialOpeningHoursSpecification([{ startDate: "2026-12-24", endDate: "2026-12-27" }])).toEqual([
      { "@type": "OpeningHoursSpecification", validFrom: "2026-12-24", validThrough: "2026-12-27", opens: "00:00", closes: "00:00" },
    ]);
  });
});
