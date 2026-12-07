import { afterEach, describe, expect, it, vi } from "vitest";
import { getSiteBaseUrl } from "@/lib/site-url";

afterEach(() => {
  vi.unstubAllEnvs();
});

const setEnv = (appBaseUrl: string | undefined, publicAppUrl: string | undefined) => {
  vi.stubEnv("APP_BASE_URL", appBaseUrl);
  vi.stubEnv("NEXT_PUBLIC_APP_URL", publicAppUrl);
};

describe("getSiteBaseUrl", () => {
  it("returns the production origin when nothing is configured", () => {
    setEnv(undefined, undefined);
    expect(getSiteBaseUrl()).toBe("https://www.tlaloc-restaurant.pt");
  });

  it("prefers APP_BASE_URL over NEXT_PUBLIC_APP_URL", () => {
    setEnv("https://app.example.test", "https://public.example.test");
    expect(getSiteBaseUrl()).toBe("https://app.example.test");
  });

  it("uses NEXT_PUBLIC_APP_URL when APP_BASE_URL is not set", () => {
    setEnv(undefined, "https://public.example.test");
    expect(getSiteBaseUrl()).toBe("https://public.example.test");
  });

  it("adds https:// to a bare host", () => {
    setEnv("example.test", undefined);
    expect(getSiteBaseUrl()).toBe("https://example.test");
  });

  it("keeps an explicit http origin", () => {
    setEnv("http://localhost:3000", undefined);
    expect(getSiteBaseUrl()).toBe("http://localhost:3000");
  });
});
