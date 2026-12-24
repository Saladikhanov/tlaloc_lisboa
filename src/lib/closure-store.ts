import { cache } from "react";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ClosureInput, ClosureRecord, PageClosure } from "@/lib/closure-rules";

type Row = {
  id: string;
  startDate: string;
  endDate: string;
  reason: ClosureRecord["reason"];
  noticeDays: number;
  note: string | null;
  createdBy: string;
};

const toRecord = (row: Row): ClosureRecord => ({
  id: row.id,
  startDate: row.startDate,
  endDate: row.endDate,
  reason: row.reason,
  noticeDays: row.noticeDays,
  note: row.note ?? undefined,
  createdBy: row.createdBy,
});

const getDb = () => {
  if (!prisma) throw new Error("Database is not configured.");
  return prisma;
};

/** All closures, newest first (back office). */
export async function listClosures(): Promise<ClosureRecord[]> {
  if (!prisma) return [];
  const rows = await prisma.restaurantClosure.findMany({ orderBy: { startDate: "desc" } });
  return rows.map(toRecord);
}

/** Closures that have not ended by `today`, soonest first. Used by booking checks, so errors are thrown. */
export async function listClosuresFrom(today: string): Promise<ClosureRecord[]> {
  if (!prisma) return [];
  const rows = await prisma.restaurantClosure.findMany({
    where: { endDate: { gte: today } },
    orderBy: { startDate: "asc" },
  });
  return rows.map(toRecord);
}

/**
 * Same, for public pages. The note and author are not even read, so they cannot end up in page data.
 * Errors give an empty list: the pages stay up if the database is briefly unavailable.
 */
export const listClosuresForPages = cache(async (today: string): Promise<PageClosure[]> => {
  if (!prisma) return [];
  try {
    return await prisma.restaurantClosure.findMany({
      where: { endDate: { gte: today } },
      orderBy: { startDate: "asc" },
      select: { id: true, startDate: true, endDate: true, reason: true, noticeDays: true },
    });
  } catch {
    return [];
  }
});

export async function getClosure(id: string): Promise<ClosureRecord | null> {
  if (!prisma) return null;
  const row = await prisma.restaurantClosure.findUnique({ where: { id } });
  return row ? toRecord(row) : null;
}

export type SaveResult = { closure: ClosureRecord } | { conflict: ClosureRecord };

// The overlap check and the write share one serializable transaction, so two saves cannot both pass.
const saveWithoutOverlap = (
  input: ClosureInput,
  id: string | null,
  createdBy: string,
): Promise<SaveResult> =>
  getDb().$transaction(
    async (tx) => {
      const conflict = await tx.restaurantClosure.findFirst({
        where: {
          startDate: { lte: input.endDate },
          endDate: { gte: input.startDate },
          ...(id ? { id: { not: id } } : {}),
        },
      });
      if (conflict) return { conflict: toRecord(conflict) };

      const data = { ...input, note: input.note ?? null };
      const row = id
        ? await tx.restaurantClosure.update({ where: { id }, data })
        : await tx.restaurantClosure.create({ data: { ...data, createdBy } });
      return { closure: toRecord(row) };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

export const createClosure = (input: ClosureInput, createdBy: string) =>
  saveWithoutOverlap(input, null, createdBy);

export const updateClosure = (id: string, input: ClosureInput) => saveWithoutOverlap(input, id, "");

export async function setClosureEndDate(id: string, endDate: string): Promise<void> {
  await getDb().restaurantClosure.update({ where: { id }, data: { endDate } });
}

export async function deleteClosure(id: string): Promise<void> {
  await getDb().restaurantClosure.delete({ where: { id } });
}
