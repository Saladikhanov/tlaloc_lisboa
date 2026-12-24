import { describe, expect, it } from "vitest";
import type { ClosureRecord } from "@/lib/closure-rules";
import { dayKeyboard, daysToClose, daysToReopen, parseAllowedIds, parseUpdate } from "@/lib/telegram-commands";

const today = "2026-12-24";

const closure = (startDate: string, endDate: string, extra: Partial<ClosureRecord> = {}): ClosureRecord => ({
  id: startDate,
  startDate,
  endDate,
  reason: "christmas",
  noticeDays: 14,
  createdBy: "ana",
  ...extra,
});

const command = (text: string) => ({ message: { text, chat: { id: -5 }, from: { id: 7, first_name: "Ana" } } });
const tap = (data: string) => ({
  callback_query: { id: "cb", data, from: { id: 7 }, message: { message_id: 3, chat: { id: -5 } } },
});

describe("parseUpdate", () => {
  it("reads commands, with or without the bot name", () => {
    expect(parseUpdate(command("/close"))).toMatchObject({ command: "close", user: { id: "7", name: "Ana" } });
    expect(parseUpdate(command("/open@TlalocBot"))).toMatchObject({ command: "open" });
  });

  it("reads button taps", () => {
    expect(parseUpdate(tap("p:c:2026-12-28"))).toMatchObject({
      button: { kind: "pick", action: "close", date: "2026-12-28" },
    });
    expect(parseUpdate(tap("x:abc123"))).toMatchObject({ button: { kind: "cancel", pendingId: "abc123" } });
  });

  it.each([command("/closed"), command("close"), tap("p:c:2026-13-01"), tap("zzz"), {}, null])(
    "ignores %o",
    (update) => expect(parseUpdate(update)).toBeNull(),
  );
});

describe("permissions", () => {
  it("accepts only numeric ids", () => {
    expect(parseAllowedIds(" 7, 8,abc, ")).toEqual(["7", "8"]);
    expect(parseAllowedIds(undefined)).toEqual([]);
  });
});

describe("day lists", () => {
  it("offers 14 days without closures and weekly closed days", () => {
    const days = daysToClose(today, [closure("2026-12-24", "2026-12-27")], [0]);
    expect(days[0]).toBe("2026-12-28");
    expect(days.at(-1)).toBe("2027-01-06");
    expect(days).not.toContain("2027-01-03");
  });

  it("offers only what the bot may reopen", () => {
    const closures = [
      closure("2026-12-23", "2026-12-25", { reason: "sudden" }),
      closure("2026-12-29", "2026-12-29", { reason: "other", createdBy: "telegram:Ana (7)" }),
      closure("2026-12-31", "2027-01-03"),
    ];
    expect(daysToReopen(today, closures)).toEqual(["2026-12-24", "2026-12-29"]);
  });

  it("labels today and tomorrow, two buttons per row", () => {
    const rows = dayKeyboard("close", ["2026-12-24", "2026-12-25", "2026-12-28"], today);
    expect(rows.map((row) => row.map((b) => b.text))).toEqual([["Today", "Tomorrow"], ["Mon 28 Dec"]]);
    expect(rows[1][0].callback_data).toBe("p:c:2026-12-28");
  });
});
