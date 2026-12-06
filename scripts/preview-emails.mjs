// Renders the reservation emails to HTML/text files for visual checks (no mail client needed).
// Usage: node scripts/preview-emails.mjs <output-dir> [base-url]
// Node strips the TypeScript types, so this loads src/lib/email-templates.ts directly.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildGuestConfirmedEmail, buildGuestEmail, buildStaffEmail } from "../src/lib/email-templates.ts";

const outDir = process.argv[2];
const baseUrl = process.argv[3] ?? "https://tlaloc-restaurant.pt";
if (!outDir) {
  console.error("Usage: node scripts/preview-emails.mjs <output-dir> [base-url]");
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const contact = { phoneDisplay: "+351 21 809 3388", phoneTel: "+351218093388" };
const sample = {
  greetingName: "Marta",
  fullName: "Marta Silva",
  date: "2026-12-19",
  time: "19:30",
  guests: "4",
  phone: "+351 912 345 678",
  notes: "Birthday dinner, one vegetarian guest.",
  baseUrl,
  contact,
};
const hostile = {
  ...sample,
  greetingName: `<b>x</b> & "y"`,
  fullName: `<b>x</b> & "y" <a href="https://evil.example">click</a>`,
  notes: `<script>alert(1)</script>\n${"long note ".repeat(600)}`,
};
const confirmUrl = `${baseUrl}/api/reservations-v2/confirm?token=abc123.1790000000.deadbeef`;

const variants = {
  "guest-en": buildGuestEmail({ ...sample, locale: "en" }),
  "guest-pt": buildGuestEmail({ ...sample, locale: "pt" }),
  "confirmed-en": buildGuestConfirmedEmail({ ...sample, locale: "en" }),
  "confirmed-pt": buildGuestConfirmedEmail({ ...sample, locale: "pt" }),
  "confirmed-en-hostile": buildGuestConfirmedEmail({ ...hostile, locale: "en" }),
  "staff": buildStaffEmail({ ...sample, locale: "en", confirmUrl }),
  "guest-en-hostile": buildGuestEmail({ ...hostile, locale: "en" }),
  "staff-hostile": buildStaffEmail({ ...hostile, locale: "en", confirmUrl }),
  "guest-en-no-notes": buildGuestEmail({ ...sample, notes: "", locale: "en" }),
};

for (const [name, email] of Object.entries(variants)) {
  writeFileSync(join(outDir, `${name}.html`), email.html);
  writeFileSync(join(outDir, `${name}.txt`), `Subject: ${email.subject}\n\n${email.text}\n`);
  console.log(`${name}.html  ${(Buffer.byteLength(email.html) / 1024).toFixed(1)} KB`);
}
