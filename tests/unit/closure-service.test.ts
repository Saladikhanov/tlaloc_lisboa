import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/notifications", () => ({ sendClosureStaffMessage: vi.fn() }));
vi.mock("@/lib/closure-store", () => ({
  createClosure: vi.fn(),
  updateClosure: vi.fn(),
  deleteClosure: vi.fn(),
  getClosure: vi.fn(),
  listClosuresFrom: vi.fn(),
  setClosureEndDate: vi.fn(),
}));

import { revalidatePath } from "next/cache";
import type { ClosureRecord } from "@/lib/closure-rules";
import { addClosure, closeDay, closeToday, reopenDay, reopenToday } from "@/lib/closure-service";
import { createClosure, deleteClosure, getClosure, listClosuresFrom, setClosureEndDate } from "@/lib/closure-store";
import { sendClosureStaffMessage } from "@/lib/notifications";

const record = (extra: Partial<ClosureRecord> = {}): ClosureRecord => ({
  id: "c1",
  startDate: "2026-12-07",
  endDate: "2026-12-07",
  reason: "sudden",
  noticeDays: 0,
  createdBy: "ana",
  ...extra,
});

const existing = (...closures: ClosureRecord[]) => {
  vi.mocked(listClosuresFrom).mockResolvedValue(closures);
  vi.mocked(getClosure).mockImplementation(async (id) => closures.find((c) => c.id === id) ?? null);
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-07T10:00:00Z"));
  vi.mocked(createClosure).mockImplementation(async (input, createdBy) => ({
    closure: { id: "new", createdBy, ...input },
  }));
  existing();
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe("adding", () => {
  it("saves, refreshes the public pages and tells staff", async () => {
    const result = await addClosure({ startDate: "2026-12-24", endDate: "2026-12-27", reason: "christmas" }, "ana");
    expect(result.ok).toBe(true);
    expect(revalidatePath).toHaveBeenCalledWith("/llms.txt");
    expect(sendClosureStaffMessage).toHaveBeenCalledWith(expect.stringContaining("Closure added"));
  });

  it("refuses bad input without saving", async () => {
    expect(await addClosure({}, "ana")).toMatchObject({ ok: false, status: 400 });
    expect(createClosure).not.toHaveBeenCalled();
  });

  it("reports an overlap", async () => {
    vi.mocked(createClosure).mockResolvedValue({ conflict: record() });
    const result = await addClosure({ startDate: "2026-12-07", endDate: "2026-12-08", reason: "other" }, "ana");
    expect(result).toMatchObject({ ok: false, status: 409 });
    expect(sendClosureStaffMessage).not.toHaveBeenCalled();
  });

  it("keeps the change when the staff message fails", async () => {
    vi.mocked(sendClosureStaffMessage).mockRejectedValue(new Error("down"));
    expect((await closeToday("ana")).ok).toBe(true);
  });
});

describe("closing one day", () => {
  it("makes today a sudden closure and a later day a plain one", async () => {
    await closeToday("ana");
    await closeDay("2026-12-09", "ana");
    expect(vi.mocked(createClosure).mock.calls.map((call) => call[0])).toEqual([
      expect.objectContaining({ startDate: "2026-12-07", reason: "sudden", noticeDays: 0 }),
      expect.objectContaining({ startDate: "2026-12-09", reason: "other", noticeDays: 14 }),
    ]);
  });

  it("refuses a day that is already closed", async () => {
    existing(record());
    expect(await closeToday("ana")).toMatchObject({ ok: false, status: 409 });
    expect(createClosure).not.toHaveBeenCalled();
  });
});

describe("reopening", () => {
  it("deletes a sudden closure that started today", async () => {
    existing(record());
    expect((await reopenToday("ana")).ok).toBe(true);
    expect(deleteClosure).toHaveBeenCalledWith("c1");
  });

  it("ends a longer sudden closure yesterday", async () => {
    existing(record({ startDate: "2026-12-05", endDate: "2026-12-09" }));
    await reopenToday("ana");
    expect(setClosureEndDate).toHaveBeenCalledWith("c1", "2026-12-06");
    expect(deleteClosure).not.toHaveBeenCalled();
  });

  it("leaves planned closures alone", async () => {
    existing(record({ reason: "christmas" }));
    expect((await reopenToday("ana")).ok).toBe(false);
    expect((await reopenDay("2026-12-07", "ana")).ok).toBe(false);
    expect(deleteClosure).not.toHaveBeenCalled();
  });

  it("lets the bot reopen a future day it closed, but not one from the back office", async () => {
    existing(record({ startDate: "2026-12-09", endDate: "2026-12-09", reason: "other", createdBy: "telegram:Ana (1)" }));
    expect((await reopenDay("2026-12-09", "telegram:Ana (1)")).ok).toBe(true);
    existing(record({ startDate: "2026-12-09", endDate: "2026-12-09", reason: "other" }));
    expect((await reopenDay("2026-12-09", "telegram:Ana (1)")).ok).toBe(false);
  });
});
