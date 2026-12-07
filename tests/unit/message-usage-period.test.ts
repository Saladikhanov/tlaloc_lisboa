import { describe, expect, it } from "vitest";
import {
  isValidBillingDay,
  listPeriods,
  lisbonYmd,
  MAX_BILLING_DAY,
  MIN_BILLING_DAY,
  periodAfter,
  periodContaining,
  periodFromId,
} from "@/lib/message-usage-period";

const d = (iso: string) => new Date(iso);

describe("isValidBillingDay", () => {
  it("accepts whole numbers from 1 to 28", () => {
    expect(MIN_BILLING_DAY).toBe(1);
    expect(MAX_BILLING_DAY).toBe(28);
    expect(isValidBillingDay(1)).toBe(true);
    expect(isValidBillingDay(28)).toBe(true);
  });

  it("rejects out-of-range, fractional and non-number values", () => {
    for (const value of [0, 29, -1, 1.5, "5", null, undefined, Number.NaN]) {
      expect(isValidBillingDay(value)).toBe(false);
    }
  });
});

describe("lisbonYmd", () => {
  it("uses the Lisbon calendar day, not the UTC day", () => {
    expect(lisbonYmd(d("2026-12-31T23:30:00Z"))).toEqual({ year: 2026, month: 12, day: 31 });
    expect(lisbonYmd(d("2026-06-30T23:30:00Z"))).toEqual({ year: 2026, month: 7, day: 1 });
  });
});

describe("periodContaining", () => {
  it("starts on the billing day when the moment is on or after it", () => {
    const period = periodContaining(15, d("2026-12-20T12:00:00Z"));
    expect(period.id).toBe("2026-12-15");
    expect(period.start).toEqual(d("2026-12-15T00:00:00Z"));
    expect(period.end).toEqual(d("2027-01-15T00:00:00Z"));
    expect(period.label).toBe("15 Dec 2026 - 14 Jan 2027");
  });

  it("starts in the previous month when the moment is before the billing day", () => {
    const period = periodContaining(15, d("2026-12-10T12:00:00Z"));
    expect(period.id).toBe("2026-11-15");
    expect(period.start).toEqual(d("2026-11-15T00:00:00Z"));
    expect(period.end).toEqual(d("2026-12-15T00:00:00Z"));
    expect(period.label).toBe("15 Nov - 14 Dec 2026");
  });

  it("handles billing day 1 as a calendar month", () => {
    const period = periodContaining(1, d("2026-12-20T12:00:00Z"));
    expect(period.id).toBe("2026-12-01");
    expect(period.end).toEqual(d("2027-01-01T00:00:00Z"));
    expect(period.label).toBe("1 Dec - 31 Dec 2026");
  });

  it("handles billing day 28 and the year rollover", () => {
    const period = periodContaining(28, d("2027-01-10T12:00:00Z"));
    expect(period.id).toBe("2026-12-28");
    expect(period.end).toEqual(d("2027-01-28T00:00:00Z"));
  });

  it("switches period exactly at Lisbon midnight in winter", () => {
    expect(periodContaining(15, d("2026-12-14T23:59:59Z")).id).toBe("2026-11-15");
    expect(periodContaining(15, d("2026-12-15T00:00:00Z")).id).toBe("2026-12-15");
  });

  it("switches period exactly at Lisbon midnight in summer", () => {
    expect(periodContaining(15, d("2026-07-14T22:59:59Z")).id).toBe("2026-06-15");
    expect(periodContaining(15, d("2026-07-14T23:00:00Z")).id).toBe("2026-07-15");
  });

  it("places period edges at Lisbon midnight, which is 23:00 UTC the day before in summer", () => {
    const period = periodContaining(1, d("2026-07-15T12:00:00Z"));
    expect(period.start).toEqual(d("2026-06-30T23:00:00Z"));
    expect(period.end).toEqual(d("2026-07-31T23:00:00Z"));
  });

  it("keeps edges at Lisbon midnight across the March clock change", () => {
    const period = periodContaining(28, d("2026-04-01T12:00:00Z"));
    expect(period.id).toBe("2026-03-28");
    expect(period.start).toEqual(d("2026-03-28T00:00:00Z"));
    expect(period.end).toEqual(d("2026-04-27T23:00:00Z"));
  });
});

describe("periodFromId", () => {
  it("returns the period that starts on that date", () => {
    expect(periodFromId(15, "2026-12-15")?.id).toBe("2026-12-15");
  });

  it("returns null for another day, a bad month, or text that is not a date", () => {
    expect(periodFromId(15, "2026-12-14")).toBeNull();
    expect(periodFromId(15, "2026-13-15")).toBeNull();
    expect(periodFromId(15, "2026-00-15")).toBeNull();
    expect(periodFromId(15, "garbage")).toBeNull();
    expect(periodFromId(15, "")).toBeNull();
  });
});

describe("listPeriods", () => {
  const now = d("2026-12-20T12:00:00Z");

  it("returns only the current period when there is no data", () => {
    expect(listPeriods(15, null, now).map((p) => p.id)).toEqual(["2026-12-15"]);
  });

  it("returns periods from the current one back to the one holding the first data, newest first", () => {
    const ids = listPeriods(15, d("2026-10-01T12:00:00Z"), now).map((p) => p.id);
    expect(ids).toEqual(["2026-12-15", "2026-11-15", "2026-10-15", "2026-09-15"]);
  });

  it("returns only the current period when the first data is in the future", () => {
    expect(listPeriods(15, d("2027-03-01T00:00:00Z"), now).map((p) => p.id)).toEqual(["2026-12-15"]);
  });

  it("never returns more than 120 periods", () => {
    expect(listPeriods(15, d("2000-01-01T00:00:00Z"), now)).toHaveLength(120);
  });
});

describe("periodAfter", () => {
  it("returns the same period for 0 and later periods for n", () => {
    expect(periodAfter(15, "2026-12-15", 0)?.id).toBe("2026-12-15");
    expect(periodAfter(15, "2026-12-15", 1)?.id).toBe("2027-01-15");
    expect(periodAfter(15, "2026-12-15", 2)?.id).toBe("2027-02-15");
  });

  it("returns null for a negative or fractional n and for an invalid start id", () => {
    expect(periodAfter(15, "2026-12-15", -1)).toBeNull();
    expect(periodAfter(15, "2026-12-15", 1.5)).toBeNull();
    expect(periodAfter(15, "2026-12-14", 1)).toBeNull();
  });
});
