// Suggests a fix for a mistyped email domain ("gmial.com" -> "gmail.com"). Pure, no dependency.
// Only a hint for the form: it never blocks anything.

const COMMON_DOMAINS = [
  "gmail.com",
  "hotmail.com",
  "outlook.com",
  "yahoo.com",
  "icloud.com",
  "live.com",
  "msn.com",
  "sapo.pt",
  "proton.me",
  "protonmail.com",
  "gmx.com",
  "me.com",
  "aol.com",
  "hotmail.co.uk",
  "yahoo.co.uk",
];

const distance = (a: string, b: string): number => {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const next = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = row[j];
      row[j] = next;
    }
  }
  return row[b.length];
};

/** The address with its domain fixed, or null when the domain looks right or is not close to a common one. */
export const suggestEmailFix = (value: string): string | null => {
  const email = value.trim();
  const at = email.lastIndexOf("@");
  if (at < 1) return null;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1).toLowerCase();
  if (domain.length < 4 || COMMON_DOMAINS.includes(domain)) return null;

  let best: { domain: string; score: number } | null = null;
  for (const candidate of COMMON_DOMAINS) {
    const score = distance(domain, candidate);
    // Short domains ("me.com") sit within two edits of many unrelated domains, so they only match at one edit.
    const allowed = candidate.length <= 8 ? 1 : 2;
    if (score <= allowed && (!best || score < best.score)) best = { domain: candidate, score };
  }
  return best ? `${local}@${best.domain}` : null;
};
