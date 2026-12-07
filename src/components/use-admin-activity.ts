"use client";

import { useEffect, useRef } from "react";

const PING_EVERY_MS = 2 * 60_000;

function send(body: { kind: "visit"; area: string } | { kind: "ping" }) {
  // Fire and forget: the access log must never get in the way of the back office.
  void fetch("/api/admin/activity", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {});
}

/**
 * Feature 018: tells the access log which area is open and that the person is still working.
 * A visit is sent when the open area changes. A heartbeat is sent after real input (pointer or key) while the
 * page is visible, at most every 2 minutes, so the 30-second data refreshes never make a session look busy.
 */
export function useAdminActivity(area: string, ready: boolean) {
  const lastPing = useRef(0);

  useEffect(() => {
    if (ready) {
      send({ kind: "visit", area });
      lastPing.current = Date.now();
    }
  }, [area, ready]);

  useEffect(() => {
    if (!ready) return;
    const onInput = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastPing.current < PING_EVERY_MS) return;
      lastPing.current = now;
      send({ kind: "ping" });
    };
    window.addEventListener("pointerdown", onInput, { passive: true });
    window.addEventListener("keydown", onInput, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", onInput);
      window.removeEventListener("keydown", onInput);
    };
  }, [ready]);
}
