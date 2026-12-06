export type AdminEvent = {
  type: "reservation_created";
  reservationId: string;
  guestName: string;
  date: string;
  time: string;
  createdAt: string;
};
