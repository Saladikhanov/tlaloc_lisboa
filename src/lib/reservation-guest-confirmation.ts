// Sends the guest their "reservation confirmed" email once per reservation.
// Called after a reservation becomes confirmed (staff page or admin). Never throws.
import { sendGuestConfirmedEmail } from "@/lib/notifications";
import {
  claimGuestConfirmationEmail,
  releaseGuestConfirmationEmail,
} from "@/lib/reservation-v2-store";

export const notifyGuestConfirmed = async (id: string): Promise<void> => {
  try {
    const reservation = await claimGuestConfirmationEmail(id);
    if (!reservation) {
      return; // already sent, no email, or not confirmed / archived
    }

    const result = await sendGuestConfirmedEmail(reservation);
    if (!result.sent) {
      // Let a later confirmation try again.
      await releaseGuestConfirmationEmail(id);
    }
  } catch {
    console.warn(`[email] confirmation not sent for ${id}`);
  }
};
