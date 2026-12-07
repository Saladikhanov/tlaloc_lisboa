import { NextResponse } from "next/server";
import { readAccessFilters } from "@/lib/access-log-query";
import { exportEvents, listEvents } from "@/lib/admin-access-store";
import { csvRow } from "@/lib/admin-access-summary";
import { requireDeveloper } from "@/lib/admin-request";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

// Master admin only: who signed in (or tried to), when, from where.
export async function GET(request: Request) {
  const denied = await requireDeveloper();
  if (denied) return denied;

  const url = new URL(request.url);
  const filters = readAccessFilters(url);

  try {
    if (url.searchParams.get("format") === "csv") {
      const rows = await exportEvents(filters);
      const lines = [
        csvRow(["time_utc", "outcome", "username", "role", "ip", "country", "region", "city", "browser", "os", "device", "new_location"]),
        ...rows.map((row) =>
          csvRow([row.createdAt.toISOString(), row.outcome, row.username, row.role, row.ip, row.country, row.region, row.city, row.browser, row.os, row.device, row.newLocation ? "yes" : ""]),
        ),
      ];
      return new Response(lines.join("\r\n") + "\r\n", {
        headers: {
          ...noStore,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="access-log.csv"',
        },
      });
    }

    const data = await listEvents(filters);
    return NextResponse.json({ data }, { headers: noStore });
  } catch (error) {
    console.error("Access log events failed", error);
    return NextResponse.json({ error: "Could not load the access log." }, { status: 500, headers: noStore });
  }
}
