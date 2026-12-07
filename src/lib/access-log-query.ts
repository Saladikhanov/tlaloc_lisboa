import type { AccessFilters } from "@/lib/admin-access-store";

/** Reads the shared access-log filters from a request URL. Unknown values are ignored by the store. */
export function readAccessFilters(url: URL): AccessFilters {
  const q = url.searchParams;
  return {
    username: q.get("username") ?? undefined,
    outcome: q.get("outcome") ?? undefined,
    from: q.get("from"),
    to: q.get("to"),
    includeMaster: q.get("includeMaster") === "1",
    cursor: q.get("cursor"),
    limit: Number(q.get("limit")) || undefined,
  };
}
