"use client";

import { useState } from "react";
import AdminAffectedBookings from "@/components/admin-affected-bookings";
import type { AdminReservationLine } from "@/components/admin-closure-dialog";
import AdminDialog from "@/components/admin-dialog";
import { REASON_LABELS, affectedBookings, closureOn, lisbonToday, type ClosureRecord } from "@/lib/closure-rules";

type Props = {
  closures: ClosureRecord[];
  reservations: AdminReservationLine[];
  onChanged: () => Promise<void>;
};

/** One action for a sudden closure (power cut, broken kitchen), and the way back. */
export default function AdminCloseToday({ closures, reservations, onChanged }: Props) {
  const today = lisbonToday();
  const current = closureOn(closures, today);
  const bookings = affectedBookings(reservations, today, today, today);
  const [step, setStep] = useState<"idle" | "confirm" | "done">("idle");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reopening = current?.reason === "sudden";

  const close = () => {
    setStep("idle");
    setError("");
  };

  const run = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/closures/today", { method: reopening ? "DELETE" : "POST" });
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(json.error ?? "Could not save. Please try again.");
        return;
      }
      await onChanged();
      if (!reopening && bookings.length > 0) setStep("done");
      else close();
    } catch {
      setError("No connection. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap", marginBottom: "0.9rem" }}>
      {current ? (
        <p style={{ margin: 0 }}>
          <strong>Closed today:</strong> {REASON_LABELS[current.reason]}
        </p>
      ) : null}
      {!current || reopening ? (
        <button className="btn btn-secondary" type="button" onClick={() => setStep("confirm")}>
          {reopening ? "Reopen today" : "Close today"}
        </button>
      ) : null}

      {step !== "idle" ? (
        <AdminDialog titleId="close-today-title" closeLabel="Close confirmation" onClose={close}>
          <h2 id="close-today-title">
            {step === "done" ? "Today is closed" : reopening ? "Reopen today?" : "Close today?"}
          </h2>
          {step === "confirm" ? (
            <p>
              {reopening
                ? "Guests will be able to book today again."
                : "The website shows the restaurant as closed and stops bookings for today."}
            </p>
          ) : null}
          {reopening ? null : <AdminAffectedBookings bookings={bookings} />}
          {error ? (
            <p className="admin-form-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="admin-dialog-actions">
            {step === "done" ? (
              <button className="btn btn-primary" type="button" onClick={close}>
                Done
              </button>
            ) : (
              <>
                <button className="btn btn-secondary" type="button" onClick={close}>
                  Cancel
                </button>
                <button
                  className={`btn ${reopening ? "btn-primary" : "btn-danger"}`}
                  type="button"
                  disabled={busy}
                  onClick={() => void run()}
                >
                  {busy ? "Saving…" : reopening ? "Reopen today" : "Close today"}
                </button>
              </>
            )}
          </div>
        </AdminDialog>
      ) : null}
    </div>
  );
}
