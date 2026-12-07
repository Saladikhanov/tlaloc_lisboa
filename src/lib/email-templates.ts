// Branded reservation emails (guest + staff).
//
// Pure module: no "@/" or relative imports, so scripts/preview-emails.mjs can load it
// directly. Everything that varies (contact details, base URL) is passed in.
//
// Email clients need tables and inline styles, so the markup is hand written. Palette and
// shapes follow docs/design.md: paper + deep teal, chile as the single hot accent, square
// content, 2px button radius, no gradients, no emoji. Web fonts are not reliable in mail,
// so a system sans-serif is used with the same hierarchy.

export type EmailLocale = "en" | "pt";

export type EmailContact = {
  phoneDisplay: string;
  phoneTel: string;
};

export type EmailReservation = {
  locale: EmailLocale;
  greetingName: string;
  fullName: string;
  date: string;
  time: string;
  guests: string;
  phone: string;
  notes?: string;
  baseUrl: string;
  contact: EmailContact;
};

export type StaffEmailInput = EmailReservation & { confirmUrl: string };

export type BuiltEmail = { subject: string; html: string; text: string };

const NOTES_MAX = 500;

const C = {
  paper: "#FBFBF8",
  paper2: "#F0F2EE",
  teal: "#0A2B36",
  tealMid: "#12404F",
  chile: "#D62F25",
  lime: "#C9E265",
  muted: "#4F6168",
  hair: "#D3D9D7",
  onTealSoft: "#C9D3D6",
  hairDark: "#2C5866",
  white: "#FFFFFF",
};

const FONT = `'Helvetica Neue',Helvetica,Arial,sans-serif`;

export const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const clean = (value: string | undefined): string =>
  (value ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim();

const truncate = (value: string, max: number): string =>
  value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;

const multiline = (escaped: string): string => escaped.replace(/\r?\n/g, "<br>");

const telDigits = (phone: string): string => phone.replace(/[^\d+]/g, "");

const NBSP = "\u00A0";

// Phone numbers are shown on one line: Portuguese numbers get readable groups
// (+351 935 664 323), everything else keeps the guest's own spacing, and spaces become
// non-breaking so mail apps never wrap the number in the middle.
const formatPhone = (phone: string): string => {
  const digits = telDigits(phone);
  const pt = /^(?:\+|00)?351(\d{3})(\d{3})(\d{3})$/.exec(digits);
  const local = /^(\d{3})(\d{3})(\d{3})$/.exec(digits);
  const nice = pt ? `+351 ${pt[1]} ${pt[2]} ${pt[3]}` : local ? `${local[1]} ${local[2]} ${local[3]}` : phone;
  return nice.replace(/ /g, NBSP);
};

const formatDate = (date: string, locale: EmailLocale): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) {
    return date;
  }
  const parsed = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(parsed.getTime())) {
    return date;
  }
  return new Intl.DateTimeFormat(locale === "pt" ? "pt-PT" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
};

const copy = {
  en: {
    subject: "Reservation received - Tláloc Restaurant",
    greeting: (name: string) => `Hi ${name},`,
    headline: "We received your reservation request",
    body: "We will confirm it shortly. If you need to change anything, call us.",
    preheader: (date: string, time: string) =>
      `Your request for ${date} at ${time} is in. We will confirm it shortly.`,
    labels: { name: "Name", date: "Date", time: "Time", guests: "Guests", phone: "Phone", notes: "Notes" },
    confirmed: {
      subject: "Reservation confirmed - Tláloc Restaurant",
      headline: "Your reservation is confirmed",
      body: "We look forward to seeing you. If you need to change or cancel, please call us.",
      preheader: (date: string, time: string) => `Your table is confirmed for ${date} at ${time}.`,
    },
    area: "Alcântara, Lisbon",
  },
  pt: {
    subject: "Reserva recebida - Tláloc Restaurant",
    greeting: (name: string) => `Olá ${name},`,
    headline: "Recebemos o seu pedido de reserva",
    body: "Vamos confirmar em breve. Se precisar de alterar algo, ligue-nos.",
    preheader: (date: string, time: string) =>
      `O seu pedido para ${date} às ${time} foi recebido. Vamos confirmar em breve.`,
    labels: { name: "Nome", date: "Data", time: "Hora", guests: "Convidados", phone: "Telefone", notes: "Notas" },
    confirmed: {
      subject: "Reserva confirmada - Tláloc Restaurant",
      headline: "A sua reserva está confirmada",
      body: "Esperamos por si. Se precisar de alterar ou cancelar, ligue-nos.",
      preheader: (date: string, time: string) => `A sua mesa está confirmada para ${date} às ${time}.`,
    },
    area: "Alcântara, Lisboa",
  },
} as const;

const STREET = "R. do Cruzeiro 1";

type Row = { label: string; value: string; href?: string; nowrap?: boolean };

const detailRows = (input: EmailReservation, locale: EmailLocale): Row[] => {
  const labels = copy[locale].labels;
  const notes = truncate(clean(input.notes), NOTES_MAX);
  const phone = clean(input.phone);
  const rows: Row[] = [
    { label: labels.name, value: clean(input.fullName) || "-" },
    { label: labels.date, value: formatDate(clean(input.date), locale) },
    { label: labels.time, value: clean(input.time) },
    { label: labels.guests, value: clean(input.guests) || "-" },
    {
      label: labels.phone,
      value: phone ? formatPhone(phone) : "-",
      // Always a tel link so mail apps do not auto-detect and re-wrap the number themselves.
      href: telDigits(phone) ? `tel:${telDigits(phone)}` : undefined,
      nowrap: true,
    },
  ];
  if (notes) {
    rows.push({ label: labels.notes, value: notes });
  }
  return rows;
};

// Each detail is a small label above its value, one full-width cell per line. A two-column table broke on
// phones (long names split mid-word, the phone number pushed the columns around), and stacking removes the
// column maths in every mail client.
const detailsHtml = (rows: Row[]): string => {
  const body = rows
    .map((row, index) => {
      const border = index === rows.length - 1 ? "" : `border-bottom:1px solid ${C.hair};`;
      const value = multiline(escapeHtml(row.value));
      const cell = row.href
        ? `<a class="lnk" href="${escapeHtml(row.href)}" style="color:${C.teal};text-decoration:underline;white-space:nowrap;">${value}</a>`
        : value;
      const wrap = row.nowrap ? "white-space:nowrap;" : "word-wrap:break-word;overflow-wrap:break-word;";
      return `<tr>
<td class="t-muted" style="padding:14px 0 2px 0;font:400 14px/20px ${FONT};color:${C.muted};">${escapeHtml(row.label)}</td>
</tr>
<tr>
<td class="hair t-text" style="${border}padding:0 0 14px 0;font:400 16px/22px ${FONT};color:${C.teal};${wrap}">${cell}</td>
</tr>`;
    })
    .join("\n");

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="rule" style="border-top:2px solid ${C.teal};">
${body}
</table>`;
};

const shell = (opts: {
  locale: EmailLocale;
  title: string;
  preheader: string;
  baseUrl: string;
  content: string;
  contact: EmailContact;
}): string => {
  const { locale, baseUrl, contact } = opts;
  const siteUrl = baseUrl;
  const siteLabel = baseUrl.replace(/^https?:\/\//, "");
  const logo = `${baseUrl}/icon-192.png`;

  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(opts.title)}</title>
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark;}
@media (max-width:620px){
  .container{width:100% !important;}
  .px{padding-left:20px !important;padding-right:20px !important;}
  .btn-full{width:100% !important;}
}
@media (prefers-color-scheme:dark){
  .bg-page{background-color:${C.teal} !important;}
  .bg-card{background-color:${C.tealMid} !important;}
  .t-text{color:${C.paper} !important;}
  .t-muted{color:${C.onTealSoft} !important;}
  .hair{border-color:${C.hairDark} !important;}
  .rule{border-top-color:${C.paper} !important;}
  .lnk{color:${C.lime} !important;}
  .band{border:1px solid ${C.hairDark} !important;}
}
</style>
</head>
<body class="bg-page" style="margin:0;padding:0;background-color:${C.paper2};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">${escapeHtml(opts.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="bg-page" style="background-color:${C.paper2};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="container bg-card" style="width:600px;max-width:100%;background-color:${C.paper};">
<tr><td class="band px" style="background-color:${C.teal};padding:20px 32px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle" style="padding-right:14px;"><img src="${escapeHtml(logo)}" width="48" height="48" alt="Tláloc" style="display:block;width:48px;height:48px;border-radius:50%;border:0;background-color:#000000;"></td>
<td valign="middle" style="font:700 26px/30px ${FONT};color:${C.paper};letter-spacing:-0.01em;">Tláloc</td>
</tr></table>
</td></tr>
<tr><td class="px" style="padding:32px 32px 36px 32px;">
${opts.content}
</td></tr>
<tr><td class="band px" style="background-color:${C.teal};padding:24px 32px;font:400 14px/22px ${FONT};color:${C.onTealSoft};">
<div style="font-weight:700;color:${C.paper};">Tláloc Restaurant</div>
<div>${escapeHtml(STREET)}</div>
<div>${escapeHtml(copy[locale].area)}</div>
<div style="padding-top:8px;"><a href="tel:${escapeHtml(contact.phoneTel)}" style="color:${C.lime};text-decoration:underline;">${escapeHtml(contact.phoneDisplay)}</a></div>
<div><a href="${escapeHtml(siteUrl)}" style="color:${C.lime};text-decoration:underline;">${escapeHtml(siteLabel)}</a></div>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
};

const footerText = (locale: EmailLocale, input: EmailReservation): string =>
  [
    "Tláloc Restaurant",
    STREET,
    copy[locale].area,
    input.contact.phoneDisplay,
    input.baseUrl,
  ].join("\n");

const detailsText = (rows: Row[]): string =>
  rows.map((row) => `${row.label}: ${row.value.replace(/\s*\r?\n\s*/g, " ")}`).join("\n");

export const buildGuestEmail = (input: EmailReservation): BuiltEmail => {
  const locale = input.locale;
  const t = copy[locale];
  const rows = detailRows(input, locale);
  const dateLabel = formatDate(clean(input.date), locale);
  const name = clean(input.greetingName) || clean(input.fullName);

  const content = `<p class="t-text" style="margin:0 0 20px 0;font:400 16px/24px ${FONT};color:${C.teal};">${escapeHtml(t.greeting(name))}</p>
<h1 class="t-text" style="margin:0 0 12px 0;font:700 26px/32px ${FONT};color:${C.teal};letter-spacing:-0.01em;">${escapeHtml(t.headline)}</h1>
<p class="t-text" style="margin:0 0 28px 0;font:400 16px/24px ${FONT};color:${C.teal};">${escapeHtml(t.body)}</p>
${detailsHtml(rows)}`;

  const html = shell({
    locale,
    title: t.headline,
    preheader: t.preheader(dateLabel, clean(input.time)),
    baseUrl: input.baseUrl,
    content,
    contact: input.contact,
  });

  const text = [
    t.greeting(name),
    "",
    t.headline,
    t.body,
    "",
    detailsText(rows),
    "",
    footerText(locale, input),
  ].join("\n");

  return { subject: t.subject, html, text };
};

export const buildGuestConfirmedEmail = (input: EmailReservation): BuiltEmail => {
  const locale = input.locale;
  const t = copy[locale];
  const c = t.confirmed;
  const rows = detailRows(input, locale);
  const dateLabel = formatDate(clean(input.date), locale);
  const name = clean(input.greetingName) || clean(input.fullName);

  const content = `<p class="t-text" style="margin:0 0 20px 0;font:400 16px/24px ${FONT};color:${C.teal};">${escapeHtml(t.greeting(name))}</p>
<h1 class="t-text" style="margin:0 0 12px 0;font:700 26px/32px ${FONT};color:${C.teal};letter-spacing:-0.01em;">${escapeHtml(c.headline)}</h1>
<p class="t-text" style="margin:0 0 28px 0;font:400 16px/24px ${FONT};color:${C.teal};">${escapeHtml(c.body)}</p>
${detailsHtml(rows)}`;

  const html = shell({
    locale,
    title: c.headline,
    preheader: c.preheader(dateLabel, clean(input.time)),
    baseUrl: input.baseUrl,
    content,
    contact: input.contact,
  });

  const text = [
    t.greeting(name),
    "",
    c.headline,
    c.body,
    "",
    detailsText(rows),
    "",
    footerText(locale, input),
  ].join("\n");

  return { subject: c.subject, html, text };
};

export const buildStaffEmail = (input: StaffEmailInput): BuiltEmail => {
  const locale: EmailLocale = "en";
  const rows = detailRows(input, locale);
  const dateLabel = formatDate(clean(input.date), locale);
  const confirm = escapeHtml(input.confirmUrl);
  const headline = "New reservation request";

  const content = `<h1 class="t-text" style="margin:0 0 24px 0;font:700 26px/32px ${FONT};color:${C.teal};letter-spacing:-0.01em;">${headline}</h1>
${detailsHtml(rows)}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" class="btn-full" style="margin:28px 0 0 0;">
<tr><td align="center" bgcolor="${C.chile}" style="background-color:${C.chile};border-radius:2px;">
<a href="${confirm}" style="display:block;padding:14px 28px;min-height:20px;font:700 16px/20px ${FONT};color:${C.white};text-decoration:none;text-align:center;border-radius:2px;">Confirm reservation</a>
</td></tr>
</table>
<p class="t-muted" style="margin:16px 0 0 0;font:400 13px/20px ${FONT};color:${C.muted};">If the button does not work, open this link:<br><a class="lnk" href="${confirm}" style="color:${C.teal};text-decoration:underline;word-break:break-all;">${confirm}</a></p>`;

  const html = shell({
    locale,
    title: headline,
    preheader: `${clean(input.fullName)}, ${dateLabel} at ${clean(input.time)}, ${clean(input.guests)} guests. Confirm it in one tap.`,
    baseUrl: input.baseUrl,
    content,
    contact: input.contact,
  });

  const text = [
    headline,
    "",
    detailsText(rows),
    "",
    "Confirm reservation:",
    input.confirmUrl,
    "",
    footerText(locale, input),
  ].join("\n");

  return { subject: "New reservation request", html, text };
};
