import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/working-hours-store", () => ({ listWorkingHours: vi.fn() }));
vi.mock("@/lib/reservation-closure-store", () => ({
  listReservationClosuresForDate: vi.fn(),
  listReservationClosuresForMonth: vi.fn(),
}));

vi.mock("@/lib/closure-store", () => ({ listClosuresFrom: vi.fn() }));

import { listClosuresFrom } from "@/lib/closure-store";
import {
  listAvailableReservationSlots,
  listAvailableReservationSlotsForMonth,
} from "@/lib/reservation-availability";
import {
  listReservationClosuresForDate,
  listReservationClosuresForMonth,
  type ReservationClosureRecord,
} from "@/lib/reservation-closure-store";
import { listWorkingHours, type WorkingHoursRecord } from "@/lib/working-hours-store";

const hours: WorkingHoursRecord[] = [
  { id: "sun", weekday: 0, isClosed: true, lunchOpen: null, lunchClose: null, dinnerOpen: null, dinnerClose: null },
  { id: "mon", weekday: 1, isClosed: false, lunchOpen: "12:00", lunchClose: "14:00", dinnerOpen: "19:00", dinnerClose: "20:00" },
];

const closure = (date: string, startTime: string, endTime: string): ReservationClosureRecord => ({
  id: `${date}-${startTime}`,
  date,
  startTime,
  endTime,
});

const setClosures = (closures: ReservationClosureRecord[]) => {
  vi.mocked(listReservationClosuresForDate).mockImplementation(async (date) =>
    closures.filter((entry) => entry.date === date),
  );
  vi.mocked(listReservationClosuresForMonth).mockResolvedValue(closures);
};

const at = (iso: string) => vi.setSystemTime(new Date(iso));

beforeEach(() => {
  vi.useFakeTimers();
  at("2026-12-07T08:00:00Z");
  vi.mocked(listWorkingHours).mockResolvedValue(hours);
  setClosures([]);
  vi.mocked(listClosuresFrom).mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe("listAvailableReservationSlots", () => {
  it("returns half-hour slots for each service, excluding the closing time", async () => {
    expect(await listAvailableReservationSlots("2026-12-14")).toEqual([
      "12:00", "12:30", "13:00", "13:30", "19:00", "19:30",
    ]);
  });

  it("returns nothing for a malformed or impossible date format", async () => {
    expect(await listAvailableReservationSlots("2026-1-1")).toEqual([]);
    expect(await listAvailableReservationSlots("tomorrow")).toEqual([]);
    expect(await listAvailableReservationSlots("")).toEqual([]);
  });

  it("returns nothing on a closed day or a weekday without hours", async () => {
    expect(await listAvailableReservationSlots("2026-12-13")).toEqual([]);
    expect(await listAvailableReservationSlots("2026-12-15")).toEqual([]);
  });

  it("removes slots inside a closure, keeping the end time open", async () => {
    setClosures([closure("2026-12-14", "12:30", "13:30")]);
    expect(await listAvailableReservationSlots("2026-12-14")).toEqual(["12:00", "13:30", "19:00", "19:30"]);
  });

  it("ignores closures on other dates", async () => {
    setClosures([closure("2026-12-21", "00:00", "23:59")]);
    expect(await listAvailableReservationSlots("2026-12-14")).toHaveLength(6);
  });

  it("skips a service with missing times or open at or after close", async () => {
    vi.mocked(listWorkingHours).mockResolvedValue([
      { ...hours[1], lunchClose: null, dinnerOpen: "20:00", dinnerClose: "19:00" },
    ]);
    expect(await listAvailableReservationSlots("2026-12-14")).toEqual([]);
  });

  it("on the same day offers only slots from one hour ahead, rounded up to the half hour", async () => {
    at("2026-12-07T12:30:00Z");
    expect(await listAvailableReservationSlots("2026-12-07")).toEqual(["13:30", "19:00", "19:30"]);
  });

  it("uses Lisbon time for the same-day cut-off in summer", async () => {
    vi.mocked(listWorkingHours).mockResolvedValue(hours);
    at("2026-07-13T11:30:00Z");
    expect(await listAvailableReservationSlots("2026-07-13")).toEqual(["13:30", "19:00", "19:30"]);
  });

  it("offers nothing the same day once the last slot is too close", async () => {
    at("2026-12-07T19:00:00Z");
    expect(await listAvailableReservationSlots("2026-12-07")).toEqual([]);
  });
});

describe("listAvailableReservationSlotsForMonth", () => {
  it("returns an entry for every day of the month", async () => {
    const month = await listAvailableReservationSlotsForMonth("2026-12");
    expect(Object.keys(month)).toHaveLength(31);
    expect(month["2026-12-01"]).toBe(false);
    expect(month["2026-12-31"]).toBe(false);
  });

  it("marks open days with free slots true, and closed or unlisted days false", async () => {
    const month = await listAvailableReservationSlotsForMonth("2026-12");
    expect(month["2026-12-14"]).toBe(true);
    expect(month["2026-12-13"]).toBe(false);
    expect(month["2026-12-15"]).toBe(false);
  });

  it("marks a day false when closures cover every slot", async () => {
    setClosures([closure("2026-12-14", "00:00", "23:59")]);
    const month = await listAvailableReservationSlotsForMonth("2026-12");
    expect(month["2026-12-14"]).toBe(false);
    expect(month["2026-12-21"]).toBe(true);
  });

  it("marks today false once no slot is left", async () => {
    at("2026-12-07T21:00:00Z");
    const month = await listAvailableReservationSlotsForMonth("2026-12");
    expect(month["2026-12-07"]).toBe(false);
    expect(month["2026-12-14"]).toBe(true);
  });

  it("returns an empty object for a malformed month", async () => {
    expect(await listAvailableReservationSlotsForMonth("2026/12")).toEqual({});
    expect(await listAvailableReservationSlotsForMonth("2026-1")).toEqual({});
    expect(await listAvailableReservationSlotsForMonth("")).toEqual({});
  });
});

describe("whole-day closures", () => {
  const shut = {
    id: "x",
    startDate: "2026-12-14",
    endDate: "2026-12-14",
    reason: "sudden" as const,
    noticeDays: 0,
    createdBy: "test",
  };

  it("offers no slots on a closed day and marks it unavailable in the month", async () => {
    vi.mocked(listClosuresFrom).mockResolvedValue([shut]);
    expect(await listAvailableReservationSlots("2026-12-14")).toEqual([]);
    const month = await listAvailableReservationSlotsForMonth("2026-12");
    expect(month["2026-12-14"]).toBe(false);
    expect(month["2026-12-21"]).toBe(true);
  });
});
