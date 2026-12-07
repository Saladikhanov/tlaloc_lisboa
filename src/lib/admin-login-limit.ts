import { getClientIp } from "@/lib/client-ip";
import { prisma } from "@/lib/prisma";

export { getClientIp };

/** Failed sign-ins allowed inside the window before further attempts are refused. */
export const LOGIN_WINDOW_MINUTES = 15;
const MAX_FAILURES_PER_IP = 8;
// Higher than the per-address limit so a stranger cannot easily lock the owner out of their own account.
const MAX_FAILURES_PER_USERNAME = 20;

const windowStart = () => new Date(Date.now() - LOGIN_WINDOW_MINUTES * 60_000);

/**
 * True when this address or username has used up its failed attempts.
 * Fails open on a database error: the login itself needs the same database and reports its own error.
 */
export async function isLoginBlocked(ip: string, username: string): Promise<boolean> {
  if (!prisma) return false;
  try {
    const since = windowStart();
    const [byIp, byUsername] = await Promise.all([
      prisma.adminLoginFailure.count({ where: { ip, createdAt: { gte: since } } }),
      username
        ? prisma.adminLoginFailure.count({ where: { username, createdAt: { gte: since } } })
        : Promise.resolve(0),
    ]);
    return byIp >= MAX_FAILURES_PER_IP || byUsername >= MAX_FAILURES_PER_USERNAME;
  } catch (error) {
    console.error("Admin login limit check failed", error);
    return false;
  }
}

/**
 * Remember one failed sign-in and drop rows older than a day so the table stays tiny.
 * Returns true exactly when this failure used up the allowance for the address or the username (a lock-out
 * just started), so one alert is sent per lock-out and not one per attempt.
 */
export async function recordLoginFailure(ip: string, username: string): Promise<boolean> {
  if (!prisma) return false;
  try {
    const name = username.slice(0, 100);
    await prisma.adminLoginFailure.create({ data: { ip, username: name } });
    await prisma.adminLoginFailure.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - 24 * 60 * 60_000) } },
    });
    const since = windowStart();
    const [byIp, byUsername] = await Promise.all([
      prisma.adminLoginFailure.count({ where: { ip, createdAt: { gte: since } } }),
      name ? prisma.adminLoginFailure.count({ where: { username: name, createdAt: { gte: since } } }) : Promise.resolve(0),
    ]);
    return byIp === MAX_FAILURES_PER_IP || byUsername === MAX_FAILURES_PER_USERNAME;
  } catch (error) {
    console.error("Admin login failure record failed", error);
    return false;
  }
}
