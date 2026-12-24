// Dates of a closure written for people, in English or Portuguese. Pure.

const localeFor = (locale: string) => (locale === "pt" ? "pt-PT" : "en-GB");

const asDate = (iso: string) => new Date(`${iso}T12:00:00Z`);

export const formatDay = (iso: string, locale: string): string =>
  new Intl.DateTimeFormat(localeFor(locale), {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(asDate(iso));

export function formatRange(startDate: string, endDate: string, locale: string): string {
  const format = new Intl.DateTimeFormat(localeFor(locale), { day: "numeric", month: "long", timeZone: "UTC" });
  if (startDate === endDate) return format.format(asDate(startDate));
  // Across new year formatRange() adds both years, which callers that show a year would then repeat.
  if (startDate.slice(0, 4) !== endDate.slice(0, 4)) {
    return `${format.format(asDate(startDate))} – ${format.format(asDate(endDate))}`;
  }
  return format.formatRange(asDate(startDate), asDate(endDate));
}
