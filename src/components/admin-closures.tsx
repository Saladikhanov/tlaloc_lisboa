import type { ClosureDraft } from "@/components/admin-closure-dialog";
import { formatRange } from "@/lib/closure-format";
import { REASON_LABELS, copyOneYearAhead, lisbonToday, type ClosureRecord } from "@/lib/closure-rules";

type Props = {
  closures: ClosureRecord[];
  onOpen: (draft: ClosureDraft) => void;
};

/** Whole-day closures: what is coming, and past ones ready to copy. */
export default function AdminClosures({ closures, onOpen }: Props) {
  const today = lisbonToday();
  const upcoming = closures.filter((closure) => closure.endDate >= today).reverse();
  const past = closures.filter((closure) => closure.endDate < today);

  const list = (items: ClosureRecord[]) => (
    <ul className="admin-closure-list">
      {items.map((closure) => (
        <li key={closure.id} className="admin-closure">
          <div>
            <strong>
              {formatRange(closure.startDate, closure.endDate, "en")} {closure.endDate.slice(0, 4)}
            </strong>
            <p className="admin-muted">
              {[REASON_LABELS[closure.reason], closure.note].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button className="btn btn-secondary" type="button" onClick={() => onOpen(copyOneYearAhead(closure))}>
              Copy
            </button>
            <button className="btn btn-secondary" type="button" onClick={() => onOpen(closure)}>
              {closure.endDate < today ? "View" : "Edit"}
            </button>
          </div>
        </li>
      ))}
    </ul>
  );

  return (
    <section className="card" style={{ marginBottom: "0.9rem" }}>
      <h3 style={{ marginBottom: "0.4rem" }}>Closures</h3>
      <p className="footer-note" style={{ marginTop: 0 }}>
        Holidays and other whole days off. The website announces them and stops bookings.
      </p>
      <button
        className="btn btn-primary"
        type="button"
        style={{ marginBottom: "0.75rem" }}
        onClick={() => onOpen({})}
      >
        Add closure
      </button>
      {upcoming.length > 0 ? list(upcoming) : <p className="admin-muted">No closures planned.</p>}
      {past.length > 0 ? (
        <details>
          <summary>Past closures ({past.length})</summary>
          {list(past)}
        </details>
      ) : null}
    </section>
  );
}
