import { describe, expect, it } from "vitest";
import { looksLikeBot, MIN_FILL_MS, phoneKeyOf } from "@/lib/booking-guard";

describe("phoneKeyOf", () => {
  it("keeps digits only", () => {
    expect(phoneKeyOf("+351 912-345-678")).toBe("351912345678");
  });

  it("gives the same key for the same number written differently", () => {
    expect(phoneKeyOf("+351 912 345 678")).toBe(phoneKeyOf("351912345678"));
  });

  it("keeps the last 12 digits of a longer number", () => {
    expect(phoneKeyOf("00351912345678")).toBe("351912345678");
  });

  it("falls back to the trimmed text, cut to 12 characters, when there are no digits", () => {
    expect(phoneKeyOf("  abc  ")).toBe("abc");
    expect(phoneKeyOf("abcdefghijklmnop")).toBe("abcdefghijkl");
  });
});

describe("looksLikeBot", () => {
  const now = 1_000_000;

  it("flags a filled honeypot", () => {
    expect(looksLikeBot("spam", now - 60_000, now)).toBe(true);
  });

  it("ignores a blank or non-string honeypot", () => {
    expect(looksLikeBot("", now - 60_000, now)).toBe(false);
    expect(looksLikeBot("   ", now - 60_000, now)).toBe(false);
    expect(looksLikeBot(null, now - 60_000, now)).toBe(false);
    expect(looksLikeBot(5, now - 60_000, now)).toBe(false);
  });

  it("flags a form submitted faster than the minimum fill time", () => {
    expect(looksLikeBot("", now - (MIN_FILL_MS - 1), now)).toBe(true);
  });

  it("accepts a form submitted exactly at the minimum fill time", () => {
    expect(looksLikeBot("", now - MIN_FILL_MS, now)).toBe(false);
  });

  it("flags an opened-at time in the future", () => {
    expect(looksLikeBot("", now + 5_000, now)).toBe(true);
  });

  it("allows a missing or invalid timestamp", () => {
    expect(looksLikeBot("", undefined, now)).toBe(false);
    expect(looksLikeBot("", null, now)).toBe(false);
    expect(looksLikeBot("", Number.NaN, now)).toBe(false);
    expect(looksLikeBot("", "1", now)).toBe(false);
  });
});
