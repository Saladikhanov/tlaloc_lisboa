import { describe, expect, it } from "vitest";
import { getClientIp } from "@/lib/client-ip";

const requestWith = (headers: Record<string, string>) => new Request("https://example.test/", { headers });

describe("getClientIp", () => {
  it("takes the first address of x-forwarded-for", () => {
    expect(getClientIp(requestWith({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" }))).toBe("1.2.3.4");
  });

  it("trims whitespace around the address", () => {
    expect(getClientIp(requestWith({ "x-forwarded-for": "  9.9.9.9  , 1.1.1.1" }))).toBe("9.9.9.9");
  });

  it("falls back to x-real-ip when x-forwarded-for is missing or empty", () => {
    expect(getClientIp(requestWith({ "x-real-ip": "7.7.7.7" }))).toBe("7.7.7.7");
    expect(getClientIp(requestWith({ "x-forwarded-for": "", "x-real-ip": "7.7.7.7" }))).toBe("7.7.7.7");
  });

  it("prefers x-forwarded-for over x-real-ip", () => {
    expect(getClientIp(requestWith({ "x-forwarded-for": "1.2.3.4", "x-real-ip": "7.7.7.7" }))).toBe("1.2.3.4");
  });

  it("returns unknown when no header is present", () => {
    expect(getClientIp(requestWith({}))).toBe("unknown");
  });

  it("caps the result at 64 characters", () => {
    expect(getClientIp(requestWith({ "x-forwarded-for": "a".repeat(100) }))).toHaveLength(64);
  });
});
