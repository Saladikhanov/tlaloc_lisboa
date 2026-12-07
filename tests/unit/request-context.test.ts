import { describe, expect, it } from "vitest";
import { formatLocation, getGeo, parseUserAgent, truncateUserAgent } from "@/lib/request-context";

const headers = (values: Record<string, string>) => new Headers(values);

describe("getGeo", () => {
  it("reads the Vercel location headers", () => {
    const geo = getGeo(
      headers({ "x-vercel-ip-country": "PT", "x-vercel-ip-country-region": "11", "x-vercel-ip-city": "Lisbon" }),
    );
    expect(geo).toEqual({ country: "PT", region: "11", city: "Lisbon" });
  });

  it("decodes an encoded city", () => {
    expect(getGeo(headers({ "x-vercel-ip-city": "S%C3%A3o%20Paulo" })).city).toBe("São Paulo");
  });

  it("tolerates a badly encoded city", () => {
    expect(getGeo(headers({ "x-vercel-ip-city": "100%" })).city).toBe("100%");
  });

  it("returns nulls when the headers are missing", () => {
    expect(getGeo(headers({}))).toEqual({ country: null, region: null, city: null });
  });
});

describe("formatLocation", () => {
  it("joins city and country", () => {
    expect(formatLocation({ country: "PT", region: null, city: "Lisbon" })).toBe("Lisbon, PT");
  });
  it("shows the country alone and Unknown when nothing is known", () => {
    expect(formatLocation({ country: "PT", region: null, city: null })).toBe("PT");
    expect(formatLocation({ country: null, region: null, city: null })).toBe("Unknown");
  });
});

describe("parseUserAgent", () => {
  const cases: [string, string, string, string, string][] = [
    ["chrome windows", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36", "Chrome", "Windows", "desktop"],
    ["edge windows", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0", "Edge", "Windows", "desktop"],
    ["safari mac", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15", "Safari", "macOS", "desktop"],
    ["firefox linux", "Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0", "Firefox", "Linux", "desktop"],
    ["safari iphone", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1", "Safari", "iOS", "mobile"],
    ["chrome ios", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.0.0 Mobile/15E148 Safari/604.1", "Chrome", "iOS", "mobile"],
    ["chrome android phone", "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36", "Chrome", "Android", "mobile"],
    ["chrome android tablet", "Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36", "Chrome", "Android", "tablet"],
    ["ipad", "Mozilla/5.0 (iPad; CPU OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1", "Safari", "iOS", "tablet"],
  ];

  it.each(cases)("%s", (_name, ua, browser, os, device) => {
    expect(parseUserAgent(ua)).toEqual({ browser, os, device });
  });

  it("handles empty and garbage input", () => {
    expect(parseUserAgent("")).toEqual({ browser: "Unknown", os: "Unknown", device: "unknown" });
    expect(parseUserAgent(null)).toEqual({ browser: "Unknown", os: "Unknown", device: "unknown" });
    expect(parseUserAgent("curl/8.0").device).toBe("unknown");
  });
});

describe("truncateUserAgent", () => {
  it("caps at 200 characters", () => {
    expect(truncateUserAgent("a".repeat(500))).toHaveLength(200);
    expect(truncateUserAgent(undefined)).toBe("");
  });
});
