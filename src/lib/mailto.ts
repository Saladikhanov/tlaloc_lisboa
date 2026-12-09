// mailto: links must use %20 for spaces. URLSearchParams writes "+", which mail apps show literally.
export function buildMailtoUrl(email: string, subject: string, body: string): string {
  const address = email.trim();
  if (!address) return "mailto:";
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
