import type { AdminReservationLine } from "@/components/admin-closure-dialog";

/** Bookings that fall on closed days, with a phone link for each guest. */
export default function AdminAffectedBookings({ bookings }: { bookings: AdminReservationLine[] }) {
  if (bookings.length === 0) {
    return <p className="admin-muted">No bookings on these days.</p>;
  }

  return (
    <div>
      <p>
        <strong>
          {bookings.length} booking{bookings.length === 1 ? "" : "s"} on these days.
        </strong>{" "}
        Nothing is cancelled. Please contact the guests.
      </p>
      <ul className="admin-closure-bookings">
        {bookings.map((booking) => (
          <li key={booking.id}>
            {booking.date} {booking.time} · {booking.firstName} {booking.lastName} ·{" "}
            <a href={`tel:${booking.phone.replace(/\s/g, "")}`}>{booking.phone}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}
