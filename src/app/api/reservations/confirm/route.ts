import { NextResponse } from "next/server";

// Legacy link from emails sent before the confirmation page existed.
// It never changes a booking: it only leads to the page where staff press Confirm.
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "invalid";
  return NextResponse.redirect(
    new URL(`/en/confirm/v1/${encodeURIComponent(token)}`, request.url),
    307,
  );
}
