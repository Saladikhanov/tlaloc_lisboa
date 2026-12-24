import { getTranslations } from "next-intl/server";
import { AnnouncementStrip } from "@/components/announcements";
import { Link } from "@/i18n/navigation";
import { groupNotices, lisbonToday, type PageClosure } from "@/lib/closure-rules";
import { formatRange } from "@/lib/closure-format";

type Props = {
  closures: PageClosure[];
  locale: string;
};

const Tree = () => (
  <svg className="closure-tree" viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M12 2l5 7h-2.5l4.5 6h-3l4 5H4l4-5H5l4.5-6H7zM10.5 20h3v3h-3z" />
  </svg>
);

/** Home page only: a card in the announcement area from the notice date until the closure ends. */
export default async function ClosureAnnouncement({ closures, locale }: Props) {
  const today = lisbonToday();
  const groups = groupNotices(closures, today);
  if (groups.length === 0) return null;

  const t = await getTranslations({ locale, namespace: "Closures" });
  return (
    <>
      {groups.map(({ reason, ranges }) => (
        <AnnouncementStrip key={reason} label={t("label")} tone={reason === "christmas" ? "festive" : "plain"}>
          {reason === "christmas" ? <Tree /> : null}
          <strong>{t(reason)}</strong>
          <span className="announcement-dates">
            {ranges.map((range) => (
              <span key={range.id}>{formatRange(range.startDate, range.endDate, locale)}</span>
            ))}
          </span>
          <Link href="/reserve">{t("book")}</Link>
        </AnnouncementStrip>
      ))}
    </>
  );
}
