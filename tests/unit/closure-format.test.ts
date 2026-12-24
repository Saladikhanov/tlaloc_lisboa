import { describe, expect, it } from "vitest";
import { formatRange } from "@/lib/closure-format";

describe("formatRange", () => {
  it("writes a day or a range without the year, also across new year", () => {
    expect(formatRange("2026-12-24", "2026-12-24", "en")).toBe("24 December");
    expect(formatRange("2026-12-31", "2027-01-03", "en")).toBe("31 December – 3 January");
    expect(formatRange("2026-12-31", "2027-01-03", "pt")).toBe("31 de dezembro – 3 de janeiro");
    expect(formatRange("2026-12-24", "2026-12-27", "en")).not.toContain("2026");
  });
});
