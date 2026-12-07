// Phone numbers on the booking form: digits and the usual separators only, 7 to 15 digits (E.164 limit).
// Shared by the form (typing filter + message) and the server (final check).

/** Drops everything a phone number cannot contain (letters, symbols). Keeps digits, +, space, ( ) . - */
export const sanitizePhoneInput = (value: string): string => value.replace(/[^\d+\s().-]/g, "");

export const isValidPhone = (value: string): boolean => {
  const trimmed = value.trim();
  if (!/^\+?[\d\s().-]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, "").length;
  return digits >= 7 && digits <= 15;
};
