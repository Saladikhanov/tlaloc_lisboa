import { describe, expect, it } from "vitest";
import { buildMailtoUrl } from "@/lib/mailto";

describe("buildMailtoUrl", () => {
  it("encodes spaces as %20, never as +", () => {
    const url = buildMailtoUrl("guest@example.com", "Your table at Tlaloc", "Hello Ana, see you soon");
    expect(url).toBe("mailto:guest@example.com?subject=Your%20table%20at%20Tlaloc&body=Hello%20Ana%2C%20see%20you%20soon");
    expect(url).not.toContain("+");
  });
  it("keeps line breaks and symbols readable by the mail app", () => {
    const url = buildMailtoUrl("a@b.pt", "S", "Line 1\nLine 2 & more + extra");
    expect(url).toContain("Line%201%0ALine%202%20%26%20more%20%2B%20extra");
  });
  it("returns a bare mailto: for an empty address", () => {
    expect(buildMailtoUrl("  ", "S", "B")).toBe("mailto:");
  });
});
