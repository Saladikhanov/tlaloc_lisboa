// Feature 020: every change to a closure goes through here, whether it comes from the back office or the bot.
import { revalidatePath } from "next/cache";
import {
  DEFAULT_NOTICE_DAYS,
  REASON_LABELS,
  addDays,
  closureOn,
  lisbonToday,
  validateClosure,
  type ClosureInput,
  type ClosureRecord,
} from "@/lib/closure-rules";
import { TELEGRAM_AUTHOR_PREFIX, isReopenableByBot } from "@/lib/closure-days";
import { formatRange } from "@/lib/closure-format";
import {
  createClosure,
  deleteClosure,
  getClosure,
  listClosuresFrom,
  setClosureEndDate,
  updateClosure,
  type SaveResult,
} from "@/lib/closure-store";
import { sendClosureStaffMessage } from "@/lib/notifications";

export type ClosureResult =
  | { ok: true; closure: ClosureRecord }
  | { ok: false; status: 400 | 404 | 409; error: string; conflict?: ClosureRecord };

// The home and booking pages refresh by themselves within a minute. Do not revalidatePath() them: the
// locale routes use dynamicParams = false, and on-demand revalidation then answers 404.
const refreshPublicFiles = () => revalidatePath("/llms.txt");

async function announce(change: "added" | "removed", closure: ClosureRecord, actor: string): Promise<void> {
  refreshPublicFiles();
  const who = actor.startsWith(TELEGRAM_AUTHOR_PREFIX) ? actor.slice(TELEGRAM_AUTHOR_PREFIX.length) : actor;
  try {
    await sendClosureStaffMessage(
      `Closure ${change}: ${formatRange(closure.startDate, closure.endDate, "en")} (${REASON_LABELS[closure.reason]}). By ${who}.`,
    );
  } catch {
    // A message must never undo or block the change.
  }
}

const conflictResult = (conflict: ClosureRecord): ClosureResult => ({
  ok: false,
  status: 409,
  error: `These dates overlap the closure of ${formatRange(conflict.startDate, conflict.endDate, "en")} (${REASON_LABELS[conflict.reason]}).`,
  conflict,
});

async function finishSave(result: SaveResult, actor: string): Promise<ClosureResult> {
  if ("conflict" in result) return conflictResult(result.conflict);
  await announce("added", result.closure, actor);
  return { ok: true, closure: result.closure };
}

export async function addClosure(raw: unknown, actor: string): Promise<ClosureResult> {
  const checked = validateClosure(raw, lisbonToday());
  if (!checked.ok) return { ok: false, status: 400, error: checked.error };
  return finishSave(await createClosure(checked.value, actor), actor);
}

export async function editClosure(id: string, raw: unknown, actor: string): Promise<ClosureResult> {
  const existing = await getClosure(id);
  if (!existing) return { ok: false, status: 404, error: "Closure not found." };
  const checked = validateClosure(raw, lisbonToday());
  if (!checked.ok) return { ok: false, status: 400, error: checked.error };

  const result = await updateClosure(id, checked.value);
  if ("conflict" in result) return conflictResult(result.conflict);
  const moved =
    existing.startDate !== result.closure.startDate || existing.endDate !== result.closure.endDate;
  if (moved) return finishSave(result, actor);
  refreshPublicFiles();
  return { ok: true, closure: result.closure };
}

export async function removeClosure(id: string, actor: string): Promise<ClosureResult> {
  const existing = await getClosure(id);
  if (!existing) return { ok: false, status: 404, error: "Closure not found." };
  await deleteClosure(id);
  await announce("removed", existing, actor);
  return { ok: true, closure: existing };
}

/** Closes one day: a sudden closure for today, otherwise a plain one announced at once. */
export async function closeDay(date: string, actor: string): Promise<ClosureResult> {
  const today = lisbonToday();
  const current = await listClosuresFrom(today);
  if (closureOn(current, date)) return { ok: false, status: 409, error: "That day is already closed." };
  const input: ClosureInput = {
    startDate: date,
    endDate: date,
    reason: date === today ? "sudden" : "other",
    noticeDays: date === today ? 0 : DEFAULT_NOTICE_DAYS,
  };
  return addClosure(input, actor);
}

export const closeToday = (actor: string) => closeDay(lisbonToday(), actor);

/** Ends a sudden closure that covers today. Days already spent closed stay on record. */
export async function reopenToday(actor: string): Promise<ClosureResult> {
  const today = lisbonToday();
  const closure = closureOn(await listClosuresFrom(today), today);
  if (!closure || closure.reason !== "sudden") {
    return { ok: false, status: 409, error: "Today has no sudden closure to reopen." };
  }
  if (closure.startDate === today) await deleteClosure(closure.id);
  else await setClosureEndDate(closure.id, addDays(today, -1));
  await announce("removed", { ...closure, startDate: today }, actor);
  return { ok: true, closure };
}

/** Reopen from the bot: today, or a future day the bot closed. */
export async function reopenDay(date: string, actor: string): Promise<ClosureResult> {
  const today = lisbonToday();
  const closure = closureOn(await listClosuresFrom(today), date);
  if (!closure || !isReopenableByBot(closure, today)) {
    return { ok: false, status: 409, error: "That day cannot be reopened from here." };
  }
  if (date === today && closure.reason === "sudden") return reopenToday(actor);
  return removeClosure(closure.id, actor);
}
