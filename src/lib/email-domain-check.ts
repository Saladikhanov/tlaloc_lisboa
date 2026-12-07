import { promises as dns } from "node:dns";

const LOOKUP_TIMEOUT_MS = 2000;

// Throwaway-mail providers: bookings are accepted, but they never get the guest copy.
const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "guerrillamail.net",
  "10minutemail.com",
  "10minutemail.net",
  "tempmail.com",
  "temp-mail.org",
  "trashmail.com",
  "yopmail.com",
  "sharklasers.com",
  "getnada.com",
  "dispostable.com",
  "maildrop.cc",
  "throwawaymail.com",
  "fakeinbox.com",
  "mailnesia.com",
]);

const domainOf = (email: string): string => email.trim().toLowerCase().split("@").pop() ?? "";

export const isDisposableEmail = (email: string): boolean => DISPOSABLE_DOMAINS.has(domainOf(email));

const withTimeout = <T>(promise: Promise<T>): Promise<T> =>
  Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("dns timeout")), LOOKUP_TIMEOUT_MS)),
  ]);

const isMissing = (error: unknown): boolean => {
  const code = (error as { code?: string } | null)?.code;
  return code === "ENOTFOUND" || code === "ENODATA";
};

/**
 * False only when DNS says the domain has no mail server (no MX and no address record).
 * Any timeout or other DNS trouble counts as "can receive", so a DNS hiccup never blocks a real guest.
 */
export async function emailDomainCanReceiveMail(email: string): Promise<boolean> {
  const domain = domainOf(email);
  if (!domain) return false;

  try {
    const records = await withTimeout(dns.resolveMx(domain));
    if (records.length > 0) return true;
  } catch (error) {
    if (!isMissing(error)) return true;
  }

  // No MX: mail is delivered to the domain's own address record, if it has one.
  try {
    const [v4, v6] = await withTimeout(
      Promise.all([dns.resolve4(domain).catch(() => []), dns.resolve6(domain).catch(() => [])]),
    );
    return v4.length + v6.length > 0;
  } catch {
    return true;
  }
}
