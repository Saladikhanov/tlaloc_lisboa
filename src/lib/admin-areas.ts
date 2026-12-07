// Back-office areas (the tabs) that usage is counted for. Shared by the client beacon, the API and the overview.
export const ADMIN_AREAS = [
  "reservations",
  "today",
  "calendar",
  "metrics",
  "rewards",
  "menu",
  "security",
  "hours",
  "notifications",
  "usage",
  "access",
] as const;

export type AdminArea = (typeof ADMIN_AREAS)[number];

export const isAdminArea = (value: unknown): value is AdminArea =>
  typeof value === "string" && (ADMIN_AREAS as readonly string[]).includes(value);
