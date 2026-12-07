"use client";

import { useEffect, useState } from "react";

// The navigation and the back office mount together and share one read of /api/admin/session. The request is
// forgotten as soon as it finishes: signing out and in as someone else in the same tab must not reuse an old role.
let roleRequest: Promise<string | null> | null = null;

const loadRole = (): Promise<string | null> => {
  roleRequest ??= fetch("/api/admin/session", { cache: "no-store" })
    .then((response) => (response.ok ? response.json() : null))
    .then((body: { role?: string } | null) => body?.role ?? null)
    .catch(() => null)
    .finally(() => {
      roleRequest = null;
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
