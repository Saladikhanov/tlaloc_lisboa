// Rules for the staff confirmation page. Opening a link only reads (loadConfirmation);
// the booking changes only when staff press Confirm (confirmReservation).
// Never log the token.
import { verifyReservationConfirmToken } from "@/lib/reservation-confirmation";
import { confirmReservationIfNew, getReservationById } from "@/lib/reservation-store";
import {
  confirmReservationV2IfNew,
  getReservationV2ById,
} from "@/lib/reservation-v2-store";

export type ConfirmKind = "v1" | "v2";

export type ConfirmState =
  | "review"
  | "confirmed"
  | "already_confirmed"
  | "cancelled"
  | "no_show"
  | "archived"
  | "invalid"
  | "not_found"
  | "error";

export type ConfirmSummary = {
  name: string;
  date: string;
  time: string;
  guests: string;
  phone: string;
  notes?: string;
  // Whether the guest left an email (the address itself never leaves the server).
  hasEmail: boolean;
};

export type ConfirmResult = { state: ConfirmState; summary?: ConfirmSummary };

type Loaded = {
  status: "new" | "confirmed" | "cancelled" | "no_show";
  archived: boolean;
  summary: ConfirmSummary;
};

export const isConfirmKind = (value: string): value is ConfirmKind =>
  value === "v1" || value === "v2";

const loadBooking = async (kind: ConfirmKind, id: string): Promise<Loaded | null> => {
  if (kind === "v1") {
    const row = await getReservationById(id);
    if (!row) {
      return null;
    }
    return {
      status: row.status,
      archived: false,
      summary: {
        name: `${row.firstName} ${row.lastName}`.trim(),
        date: row.date,
        time: row.time,
        guests: String(row.guests),
        phone: row.phone,
        notes: [row.occasion, row.notes].filter(Boolean).join(" / ") || undefined,
        hasEmail: Boolean(row.email),
      },
    };
  }

  const row = await getReservationV2ById(id);
  if (!row) {
    return null;
  }
  return {
    status: row.status,
    archived: Boolean(row.archivedAt),
    summary: {
      name: row.fullName,
      date: row.date,
      time: row.time,
      guests: String(row.guests),
      phone: row.phone,
      notes: row.otherInfo || undefined,
      hasEmail: Boolean(row.email),
    },
  };
};

// Order of checks: archived, then status.
const stateOf = (booking: Loaded): ConfirmState => {
  if (booking.archived) {
    return "archived";
  }
  switch (booking.status) {
    case "new":
      return "review";
    case "confirmed":
      return "already_confirmed";
    case "cancelled":
      return "cancelled";
    case "no_show":
      return "no_show";
  }
};

export const loadConfirmation = async (
  kind: ConfirmKind,
  token: string | undefined,
): Promise<ConfirmResult> => {
  const id = verifyReservationConfirmToken(token);
  if (!id) {
    return { state: "invalid" };
  }

  try {
    const booking = await loadBooking(kind, id);
    if (!booking) {
      return { state: "not_found" };
    }
    return { state: stateOf(booking), summary: booking.summary };
  } catch {
    return { state: "error" };
  }
};

export const confirmReservation = async (
  kind: ConfirmKind,
  token: string | undefined,
): Promise<ConfirmResult> => {
  const id = verifyReservationConfirmToken(token);
  if (!id) {
    return { state: "invalid" };
  }

  try {
    // The conditional update refuses anything that is not "new" (and not archived), so no
    // read is needed first; one read afterwards gives the state to show.
    const changed =
      kind === "v1" ? await confirmReservationIfNew(id) : await confirmReservationV2IfNew(id);

    const after = await loadBooking(kind, id);
    if (!after) {
      return { state: "not_found" };
    }

    if (changed > 0) {
      return { state: "confirmed", summary: after.summary };
    }
    // Nothing changed: either it was already settled, or it is somehow still "new".
    const current = stateOf(after);
    return current === "review"
      ? { state: "error" }
      : { state: current, summary: after.summary };
  } catch {
    return { state: "error" };
  }
};
