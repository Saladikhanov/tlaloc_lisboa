// The announcement area of the home page: cards floating just under the header, over the page. Closures are the first kind;
// another kind (a promotion, an event) is one more child built with AnnouncementStrip.
// Children are shown in order, so put the most important first.

export function Announcements({ children }: { children: React.ReactNode }) {
  return <div className="announcements">{children}</div>;
}

type StripProps = {
  label: string;
  /** "festive" is the dark seasonal look; "plain" suits everything else. */
  tone?: "plain" | "festive";
  children: React.ReactNode;
};

export function AnnouncementStrip({ label, tone = "plain", children }: StripProps) {
  return (
    <aside className={tone === "festive" ? "announcement festive" : "announcement"} aria-label={label}>
      {children}
    </aside>
  );
}
