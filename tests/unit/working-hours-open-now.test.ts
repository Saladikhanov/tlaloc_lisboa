import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computeIsOpenNow, getLisbonNow } from "@/lib/working-hours-open-now";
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

const at = (iso: string) => vi.setSystemTime(new Date(iso));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("getLisbonNow", () => {
  it("reads Lisbon winter time (UTC+0)", () => {
    at("2026-12-07T13:05:00Z");
    expect(getLisbonNow()).toEqual({ weekday: 1, minutes: 13 * 60 + 5 });
  });

  it("reads Lisbon summer time (UTC+1)", () => {
    at("2026-07-13T12:05:00Z");
    expect(getLisbonNow()).toEqual({ weekday: 1, minutes: 13 * 60 + 5 });
  });

  it("rolls the weekday over at Lisbon midnight, not UTC midnight", () => {
    at("2026-07-12T23:30:00Z");
    expect(getLisbonNow()).toEqual({ weekday: 1, minutes: 30 });
    at("2026-12-06T23:30:00Z");
    expect(getLisbonNow()).toEqual({ weekday: 0, minutes: 23 * 60 + 30 });
  });
});

describe("computeIsOpenNow", () => {
  const monday = [day({ weekday: 1 })];

  it("is open inside the lunch and dinner service", () => {
    at("2026-12-07T13:00:00Z");
    expect(computeIsOpenNow(monday)).toBe(true);
    at("2026-12-07T20:00:00Z");
    expect(computeIsOpenNow(monday)).toBe(true);
  });

  it("is closed between services and outside opening hours", () => {
    at("2026-12-07T16:00:00Z");
    expect(computeIsOpenNow(monday)).toBe(false);
    at("2026-12-07T08:00:00Z");
    expect(computeIsOpenNow(monday)).toBe(false);
    at("2026-12-07T23:00:00Z");
    expect(computeIsOpenNow(monday)).toBe(false);
  });

  it("counts both the opening minute and the closing minute as open", () => {
    at("2026-12-07T11:59:00Z");
    expect(computeIsOpenNow(monday)).toBe(false);
    at("2026-12-07T12:00:00Z");
    expect(computeIsOpenNow(monday)).toBe(true);
    at("2026-12-07T15:00:00Z");
    expect(computeIsOpenNow(monday)).toBe(true);
    at("2026-12-07T15:01:00Z");
    expect(computeIsOpenNow(monday)).toBe(false);
  });

  it("converts the clock to Lisbon in summer", () => {
    at("2026-07-13T10:59:00Z");
    expect(computeIsOpenNow(monday)).toBe(false);
    at("2026-07-13T11:00:00Z");
    expect(computeIsOpenNow(monday)).toBe(true);
  });

  it("is closed on a closed day", () => {
    at("2026-12-07T13:00:00Z");
    expect(computeIsOpenNow([day({ weekday: 1, isClosed: true })])).toBe(false);
  });

  it("is closed when today has no entry or the schedule is empty", () => {
    at("2026-12-08T13:00:00Z");
    expect(computeIsOpenNow(monday)).toBe(false);
    expect(computeIsOpenNow([])).toBe(false);
  });

  it("ignores a service with missing times, malformed times, or open at or after close", () => {
    at("2026-12-07T13:00:00Z");
    expect(computeIsOpenNow([day({ lunchClose: null, dinnerOpen: null, dinnerClose: null })])).toBe(false);
    expect(computeIsOpenNow([day({ lunchOpen: "ab:cd", dinnerOpen: null, dinnerClose: null })])).toBe(false);
    expect(computeIsOpenNow([day({ lunchOpen: "15:00", lunchClose: "12:00", dinnerOpen: null })])).toBe(false);
    expect(computeIsOpenNow([day({ lunchOpen: "13:00", lunchClose: "13:00", dinnerOpen: null })])).toBe(false);
  });
});

describe("computeIsOpenNow with closures", () => {
  it("is closed during a closure, even inside opening hours", () => {
    at("2026-12-07T13:00:00Z");
    expect(computeIsOpenNow([day({})])).toBe(true);
    expect(computeIsOpenNow([day({})], [{ startDate: "2026-12-07", endDate: "2026-12-07" }])).toBe(false);
  });
});
