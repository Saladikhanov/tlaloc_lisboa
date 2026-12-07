import { describe, expect, it } from "vitest";
import { suggestEmailFix } from "@/lib/email-typo";

describe("suggestEmailFix", () => {
  it("fixes common domain typos", () => {
    expect(suggestEmailFix("ana@gmial.com")).toBe("ana@gmail.com");
    expect(suggestEmailFix("ana@hotmial.com")).toBe("ana@hotmail.com");
    expect(suggestEmailFix("ana@gmail.con")).toBe("ana@gmail.com");
  });

  it("keeps the local part exactly as typed", () => {
    expect(suggestEmailFix("Ana.Silva+1@gmial.com")).toBe("Ana.Silva+1@gmail.com");
  });

  it("trims whitespace around the address", () => {
    expect(suggestEmailFix("  ana@gmial.com  ")).toBe("ana@gmail.com");
  });

  it("returns null for a correct common domain, in any case", () => {
    expect(suggestEmailFix("ana@gmail.com")).toBeNull();
    expect(suggestEmailFix("ana@GMAIL.COM")).toBeNull();
  });

  it("returns null for a domain that is not close to a common one", () => {
    expect(suggestEmailFix("ana@example.org")).toBeNull();
    expect(suggestEmailFix("ana@restaurant.pt")).toBeNull();
  });

  it("returns null for a very short domain", () => {
    expect(suggestEmailFix("ana@x")).toBeNull();
    expect(suggestEmailFix("ana@a.b")).toBeNull();
  });

  it("returns null when there is no local part or no @", () => {
    expect(suggestEmailFix("@gmial.com")).toBeNull();
    expect(suggestEmailFix("ana.gmial.com")).toBeNull();
    expect(suggestEmailFix("")).toBeNull();
  });

  it("matches short domains only at one edit", () => {
    expect(suggestEmailFix("ana@me.co")).toBe("ana@me.com");
    expect(suggestEmailFix("ana@mx.xyz")).toBeNull();
  });
});
