"use client";

import { useEffect, useState } from "react";

// One shared read of /api/admin/session, so the navigation and the back office do not each fetch it.
let roleRequest: Promise<string | null> | null = null;

const loadRole = (): Promise<string | null> => {
  roleRequest ??= fetch("/api/admin/session", { cache: "no-store" })
    .then((response) => (response.ok ? response.json() : null))
    .then((body: { role?: string } | null) => body?.role ?? null)
    .catch(() => {
      roleRequest = null;
      return null;
    });
  return roleRequest;
};

/** The signed-in role, once known. `loaded` is false until the first answer arrives. */
export function useAdminRole(): { role: string | null; loaded: boolean; isMaster: boolean } {
  const [state, setState] = useState<{ role: string | null; loaded: boolean }>({ role: null, loaded: false });

  useEffect(() => {
    let cancelled = false;
    void loadRole().then((role) => {
      if (!cancelled) setState({ role, loaded: true });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return { ...state, isMaster: state.role === "developer" };
}
