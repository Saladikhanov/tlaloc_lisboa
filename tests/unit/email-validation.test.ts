import { describe, expect, it } from "vitest";
import { isValidEmail } from "@/lib/email-validation";

describe("isValidEmail", () => {
  it("accepts ordinary addresses", () => {
    expect(isValidEmail("ana@example.com")).toBe(true);
    expect(isValidEmail("ana.silva+table@mail.example.pt")).toBe(true);
    expect(isValidEmail("a@b.co")).toBe(true);
  });

  it("ignores surrounding whitespace", () => {
    expect(isValidEmail("  ana@example.com  ")).toBe(true);
  });

  it("rejects empty and blank values", () => {
    expect(isValidEmail("")).toBe(false);
    expect(isValidEmail("   ")).toBe(false);
  });

  it("rejects a missing or repeated @", () => {
    expect(isValidEmail("ana.example.com")).toBe(false);
    expect(isValidEmail("ana@@example.com")).toBe(false);
    expect(isValidEmail("a@b@example.com")).toBe(false);
  });

  it("rejects an empty local part or domain", () => {
    expect(isValidEmail("@example.com")).toBe(false);
    expect(isValidEmail("ana@")).toBe(false);
  });

  it("rejects spaces inside the address", () => {
    expect(isValidEmail("a na@example.com")).toBe(false);
    expect(isValidEmail("ana@exa mple.com")).toBe(false);
  });

  it("needs a domain with at least two labels, none empty or edged by a dash", () => {
    expect(isValidEmail("ana@localhost")).toBe(false);
    expect(isValidEmail("ana@example..com")).toBe(false);
    expect(isValidEmail("ana@.example.com")).toBe(false);
    expect(isValidEmail("ana@example.com.")).toBe(false);
    expect(isValidEmail("ana@-example.com")).toBe(false);
    expect(isValidEmail("ana@example-.com")).toBe(false);
  });

  it("limits the local part to 64 characters", () => {
    expect(isValidEmail(`${"a".repeat(64)}@example.com`)).toBe(true);
    expect(isValidEmail(`${"a".repeat(65)}@example.com`)).toBe(false);
  });

  it("limits the whole address to 254 characters", () => {
    const domain = `${"b".repeat(63)}.${"b".repeat(63)}.${"b".repeat(63)}.co`;
    expect(isValidEmail(`${"a".repeat(64)}@${domain}`)).toBe(false);
  });
});
