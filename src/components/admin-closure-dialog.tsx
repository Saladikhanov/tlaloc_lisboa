"use client";

import { useState } from "react";
import AdminAffectedBookings from "@/components/admin-affected-bookings";
import AdminDialog from "@/components/admin-dialog";
import {
  CLOSURE_REASONS,
  DEFAULT_NOTICE_DAYS,
  MAX_NOTE_LENGTH,
  MAX_NOTICE_DAYS,
  REASON_LABELS,
  affectedBookings,
  lisbonToday,
  type ClosureInput,
} from "@/lib/closure-rules";

export type AdminReservationLine = {
  id: string;
  date: string;
  time: string;
  firstName: string;
  lastName: string;
  phone: string;
  status: string;
};

/** An existing closure has an id; a new or copied one does not. */
export type ClosureDraft = Partial<ClosureInput> & { id?: string };

type Props = {
  draft: ClosureDraft;
  reservations: AdminReservationLine[];
  onClose: () => void;
  onChanged: () => Promise<void>;
};

export default function AdminClosureDialog({ draft, reservations, onClose, onChanged }: Props) {
  const today = lisbonToday();
  const [form, setForm] = useState({
    startDate: draft.startDate ?? "",
    endDate: draft.endDate ?? "",
    reason: draft.reason ?? "christmas",
    noticeDays: String(draft.noticeDays ?? DEFAULT_NOTICE_DAYS),
    note: draft.note ?? "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [saved, setSaved] = useState(false);

  const isEdit = Boolean(draft.id);
  // A finished closure is kept for copying; it can only be deleted.
  const isPast = isEdit && Boolean(draft.endDate) && draft.endDate! < today;
  const bookings =
    form.startDate && form.endDate
      ? affectedBookings(reservations, form.startDate, form.endDate, today)
      : [];

  const send = async (method: "POST" | "PATCH" | "DELETE") => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(draft.id ? `/api/admin/closures/${draft.id}` : "/api/admin/closures", {
        method,
        headers: { "Content-Type": "application/json" },
        body:
          method === "DELETE"
            ? undefined
            : JSON.stringify({ ...form, noticeDays: Number(form.noticeDays) }),
      });
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(json.error ?? "Could not save. Please try again.");
        return;
      }
      await onChanged();
      // After saving, keep the dialog open when there are guests to contact.
      if (method !== "DELETE" && bookings.length > 0) setSaved(true);
      else onClose();
    } catch {
      setError("No connection. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));

  return (
    <AdminDialog titleId="closure-dialog-title" closeLabel="Close closure form" onClose={onClose} wide>
      <h2 id="closure-dialog-title">
        {saved ? "Closure saved" : isEdit ? "Edit closure" : "New closure"}
      </h2>

      {saved ? (
        <>
          <AdminAffectedBookings bookings={bookings} />
          <div className="admin-dialog-actions">
            <button className="btn btn-primary" type="button" onClick={onClose}>
              Done
            </button>
          </div>
        </>
      ) : (
        <form
          className="admin-dialog-form"
          onSubmit={(event) => {
            event.preventDefault();
            void send(isEdit ? "PATCH" : "POST");
          }}
        >
          <div className="admin-dialog-fields">
            <div>
              <label htmlFor="closure-start">First day</label>
              <input
                id="closure-start"
                name="startDate"
                type="date"
                required
                disabled={isPast}
                value={form.startDate}
                onChange={(event) =>
                  set({
                    startDate: event.target.value,
                    endDate: form.endDate < event.target.value ? event.target.value : form.endDate,
                  })
                }
              />
            </div>
            <div>
              <label htmlFor="closure-end">Last day</label>
              <input
                id="closure-end"
                name="endDate"
                type="date"
                required
                disabled={isPast}
                min={form.startDate || today}
                value={form.endDate}
                onChange={(event) => set({ endDate: event.target.value })}
              />
            </div>
            <div>
              <label htmlFor="closure-kind">Reason</label>
              <select
                id="closure-kind"
                name="reason"
                disabled={isPast}
                value={form.reason}
                onChange={(event) => set({ reason: event.target.value as ClosureInput["reason"] })}
              >
                {CLOSURE_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {REASON_LABELS[reason]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="closure-notice">Show on website (days before)</label>
              <input
                id="closure-notice"
                name="noticeDays"
                type="number"
                min={0}
                max={MAX_NOTICE_DAYS}
                required
                disabled={isPast}
                value={form.noticeDays}
                onChange={(event) => set({ noticeDays: event.target.value })}
              />
            </div>
            <div className="admin-dialog-fields-wide">
              <label htmlFor="closure-note">Private note (optional, guests never see it)</label>
              <input
                id="closure-note"
                name="note"
                autoComplete="off"
                maxLength={MAX_NOTE_LENGTH}
                disabled={isPast}
                value={form.note}
                onChange={(event) => set({ note: event.target.value })}
              />
            </div>
          </div>

          {form.startDate && form.endDate && !isPast ? <AdminAffectedBookings bookings={bookings} /> : null}
          {error ? (
            <p className="admin-form-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="admin-dialog-actions">
            {isEdit ? (
              <button
                className={`btn ${confirmingDelete ? "btn-danger" : "btn-secondary"}`}
                type="button"
                disabled={busy}
                onClick={() => (confirmingDelete ? void send("DELETE") : setConfirmingDelete(true))}
              >
                {confirmingDelete ? "Yes, delete closure" : "Delete"}
              </button>
            ) : null}
            <button className="btn btn-secondary" type="button" onClick={onClose}>
              Cancel
            </button>
            {isPast ? null : (
              <button className="btn btn-primary" type="submit" disabled={busy}>
                {busy ? "Saving…" : "Save closure"}
              </button>
            )}
          </div>
        </form>
      )}
    </AdminDialog>
  );
}
