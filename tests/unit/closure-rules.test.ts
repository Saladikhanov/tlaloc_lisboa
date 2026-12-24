import { describe, expect, it } from "vitest";
import {
  affectedBookings,
  closureOn,
  closureState,
  copyOneYearAhead,
  groupNotices,
  lisbonToday,
  nextOpenDay,
  overlaps,
  toPublicClosures,
  validateClosure,
  type ClosureRecord,
} from "@/lib/closure-rules";

const closure = (startDate: string, endDate: string, extra: Partial<ClosureRecord> = {}): ClosureRecord => ({
  id: startDate,
  startDate,
  endDate,
  reason: "christmas",
  noticeDays: 14,
  createdBy: "test",
  ...extra,
});

const today = "2026-12-01";
const valid = { startDate: "2026-12-24", endDate: "2026-12-27", reason: "christmas" };

describe("validateClosure", () => {
  it("accepts a range and fills the default notice", () => {
    expect(validateClosure(valid, today)).toEqual({ ok: true, value: { ...valid, noticeDays: 14, note: undefined } });
  });

  it.each([
    [{ ...valid, endDate: "2026-12-23" }, "before the first day"],
    [{ ...valid, startDate: "2026-11-01", endDate: "2026-11-30" }, "in the past"],
    [{ ...valid, startDate: "2026-02-30" }, "first and last day"],
    [{ ...valid, endDate: "2027-12-25" }, "a year"],
    [{ ...valid, reason: "party" }, "reason"],
    [{ ...valid, noticeDays: 91 }, "Notice"],
    [{ ...valid, noticeDays: 1.5 }, "Notice"],
    [{ ...valid, note: "x".repeat(501) }, "note"],
  ])("refuses %o", (input, message) => {
    const result = validateClosure(input, today);
    expect(result.ok === false && result.error).toContain(message);
  });
});

describe("dates", () => {
  it("reads today in Lisbon", () => {
    expect(lisbonToday(new Date("2026-07-12T23:30:00Z"))).toBe("2026-07-13");
  });

  it("finds overlap and the closure on a day, edges included", () => {
    const a = closure("2026-12-24", "2026-12-27");
    expect(overlaps(a, closure("2026-12-27", "2026-12-28"))).toBe(true);
    expect(overlaps(a, closure("2026-12-28", "2026-12-28"))).toBe(false);
    expect(closureOn([a], "2026-12-27")).toBe(a);
    expect(closureOn([a], "2026-12-28")).toBeUndefined();
  });

  it("moves through upcoming, announced, active and past", () => {
    const a = closure("2026-12-24", "2026-12-27");
    expect(closureState(a, "2026-12-09")).toBe("upcoming");
    expect(closureState(a, "2026-12-10")).toBe("announced");
    expect(closureState(a, "2026-12-24")).toBe("active");
    expect(closureState(a, "2026-12-28")).toBe("past");
  });

  it("gives the next open day across closures, closed weekdays and new year", () => {
    const closures = [closure("2026-12-31", "2027-01-02")];
    // 3 January 2027 is a Sunday.
    expect(nextOpenDay("2026-12-31", closures, [0])).toBe("2027-01-04");
  });

  it("puts two ranges with the same reason in one notice", () => {
    const groups = groupNotices(
      [
        closure("2026-12-31", "2027-01-03"),
        closure("2026-12-24", "2026-12-27"),
        closure("2027-05-01", "2027-05-01", { reason: "public_holiday" }),
      ],
      "2026-12-20",
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].ranges.map((r) => r.startDate)).toEqual(["2026-12-24", "2026-12-31"]);
  });

  it("copies a closure one year ahead, keeping 29 February valid", () => {
    expect(copyOneYearAhead(closure("2028-02-29", "2028-03-01"))).toMatchObject({
      startDate: "2029-02-28",
      endDate: "2029-03-01",
    });
  });
});

describe("affectedBookings", () => {
  const booking = (date: string, status: string) => ({ date, time: "20:00", status });

  it("keeps only active bookings on closed days from today on", () => {
    const list = [
      booking("2026-12-25", "confirmed"),
      booking("2026-12-24", "new"),
      booking("2026-12-24", "cancelled"),
      booking("2026-12-23", "new"),
      booking("2026-12-28", "new"),
    ];
    expect(affectedBookings(list, "2026-12-23", "2026-12-27", "2026-12-24").map((b) => b.date)).toEqual([
      "2026-12-24",
      "2026-12-25",
    ]);
  });
});

describe("toPublicClosures", () => {
  it("hides notes and authors, and the reason until the closure is announced", () => {
    const hidden = closure("2027-03-01", "2027-03-02", { reason: "private_event", note: "secret" });
    expect(toPublicClosures([hidden], "2026-12-01")).toEqual([
      { startDate: "2027-03-01", endDate: "2027-03-02", reason: "other" },
    ]);
    expect(toPublicClosures([hidden], "2027-02-20")[0].reason).toBe("private_event");
  });
});
