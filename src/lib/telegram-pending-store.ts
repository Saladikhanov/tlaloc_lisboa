import { prisma } from "@/lib/prisma";

const CONFIRM_WINDOW_MS = 5 * 60_000;

export type PendingAction = { action: "close" | "open"; date: string };

const getDb = () => {
  if (!prisma) throw new Error("Database is not configured.");
  return prisma;
};

export async function createPendingAction(input: PendingAction & { telegramUserId: string }): Promise<string> {
  const db = getDb();
  await db.telegramPendingAction.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 86_400_000) } } });
  const row = await db.telegramPendingAction.create({
    data: { ...input, expiresAt: new Date(Date.now() + CONFIRM_WINDOW_MS) },
  });
  return row.id;
}

/** Uses the action up. null when expired, already used or asked for by someone else. */
export async function claimPendingAction(id: string, telegramUserId: string): Promise<PendingAction | null> {
  const db = getDb();
  // One conditional update, so a double tap can only succeed once.
  const { count } = await db.telegramPendingAction.updateMany({
    where: { id, telegramUserId, usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  if (count !== 1) return null;
  const row = await db.telegramPendingAction.findUnique({ where: { id } });
  return row ? { action: row.action as PendingAction["action"], date: row.date } : null;
}
