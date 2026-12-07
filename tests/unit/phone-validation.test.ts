import { describe, expect, it } from "vitest";
import { isValidPhone, sanitizePhoneInput } from "@/lib/phone-validation";

describe("sanitizePhoneInput", () => {
  it("keeps digits, plus, spaces, brackets, dots and dashes", () => {
    expect(sanitizePhoneInput("+351 (91) 234.56-78")).toBe("+351 (91) 234.56-78");
  });

  it("drops letters and symbols", () => {
    expect(sanitizePhoneInput("abc+351 912!#345 678x")).toBe("+351 912345 678");
  });

  it("returns an empty string for an empty or all-invalid value", () => {
    expect(sanitizePhoneInput("")).toBe("");
    expect(sanitizePhoneInput("abc")).toBe("");
  });
});

describe("isValidPhone", () => {
  it("accepts plain and formatted numbers", () => {
    expect(isValidPhone("912345678")).toBe(true);
    expect(isValidPhone("+351 912 345 678")).toBe(true);
    expect(isValidPhone("(21) 123-4567")).toBe(true);
  });

  it("ignores surrounding whitespace", () => {
    expect(isValidPhone("  912345678  ")).toBe(true);
  });

  it("requires at least 7 digits", () => {
    expect(isValidPhone("123456")).toBe(false);
    expect(isValidPhone("1234567")).toBe(true);
  });

  it("allows at most 15 digits", () => {
    expect(isValidPhone("1".repeat(15))).toBe(true);
    expect(isValidPhone("1".repeat(16))).toBe(false);
  });

  it("rejects letters, symbols and a plus anywhere but the start", () => {
    expect(isValidPhone("91234x678")).toBe(false);
    expect(isValidPhone("912#345678")).toBe(false);
    expect(isValidPhone("912+345678")).toBe(false);
    expect(isValidPhone("++351912345678")).toBe(false);
  });

  it("rejects empty and blank values", () => {
    expect(isValidPhone("")).toBe(false);
    expect(isValidPhone("   ")).toBe(false);
  });
});
