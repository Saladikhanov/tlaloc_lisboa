// Rules for the staff confirmation page. Opening a link only reads (loadConfirmation);
// the booking changes only when staff press Confirm (confirmReservation).
// Never log the token.
import { verifyReservationConfirmToken } from "@/lib/reservation-confirmation";
import { confirmReservationIfNew, getReservationById } from "@/lib/reservation-store";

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

const loadBooking = async (id: string): Promise<Loaded | null> => {
  const row = await getReservationById(id);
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
  token: string | undefined,
): Promise<ConfirmResult> => {
  const id = verifyReservationConfirmToken(token);
  if (!id) {
    return { state: "invalid" };
  }

  try {
    const booking = await loadBooking(id);
    if (!booking) {
      return { state: "not_found" };
    }
    return { state: stateOf(booking), summary: booking.summary };
  } catch {
    return { state: "error" };
  }
};

export const confirmReservation = async (
  token: string | undefined,
): Promise<ConfirmResult> => {
  const id = verifyReservationConfirmToken(token);
  if (!id) {
    return { state: "invalid" };
  }

  try {
    // The conditional update refuses anything that is not "new" (and not archived), so no
    // read is needed first; one read afterwards gives the state to show.
    const changed = await confirmReservationIfNew(id);

    const after = await loadBooking(id);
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
