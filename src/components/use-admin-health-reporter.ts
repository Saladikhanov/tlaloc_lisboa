"use client";

import { useEffect } from "react";

const REPORT_URL = "/api/admin/health-report";
const DEDUPE_MS = 60_000;

/**
 * Feature 018: the back office reports its own problems to the master admin: an uncaught screen error, and any
 * admin API call that answers 5xx (many routes catch their own errors and answer 500, which the server cannot see).
 * 4xx answers, cancelled requests and a lost connection are not reported. Reporting never changes a response.
 */
export function useAdminHealthReporter(area: string) {
  useEffect(() => {
    const originalFetch = window.fetch.bind(window);
    const recent = new Map<string, number>();

    const report = (body: Record<string, unknown>) => {
      const key = `${body.kind}|${body.area}|${body.place}|${body.status ?? ""}`;
      const now = Date.now();
      if (now - (recent.get(key) ?? 0) < DEDUPE_MS) return;
      recent.set(key, now);
      // The original fetch, so a failing report endpoint can never trigger another report.
      void originalFetch(REPORT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        keepalive: true,
      }).catch(() => {});
    };

    const pathOf = (input: RequestInfo | URL): string => {
      try {
        const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        return new URL(raw, window.location.origin).pathname;
      } catch {
        return "";
      }
    };

    window.fetch = async (input, init) => {
      const response = await originalFetch(input, init);
      try {
        const path = pathOf(input);
        if (response.status >= 500 && response.status <= 599 && path.startsWith("/api/admin/") && path !== REPORT_URL) {
          report({ kind: "api_error", area, place: path, status: response.status, message: response.statusText });
        }
      } catch {
        /* reporting must not touch the response */
      }
      return response;
    };

    const onError = (event: ErrorEvent) => {
      report({ kind: "client_error", area, place: window.location.pathname, message: event.message });
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason as { message?: string } | string | undefined;
      report({ kind: "client_error", area, place: window.location.pathname, message: typeof reason === "string" ? reason : reason?.message ?? "Unhandled rejection" });
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);

    return () => {
      window.fetch = originalFetch;
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, [area]);
}
