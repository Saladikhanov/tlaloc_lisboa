import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword, type AdminRole } from "@/lib/admin-auth";

const getPrisma = () => {
  if (!prisma) {
    throw new Error("DATABASE_URL is not configured.");
  }

  return prisma;
};

export async function ensureBootstrapAdmin(): Promise<void> {
  const db = getPrisma();
  const count = await db.adminUser.count();
  if (count > 0) {
    return;
  }

  const username = process.env.ADMIN_USERNAME;
  const password = process.env.ADMIN_PASSWORD;

  if (!username || !password) {
    return;
  }

  await db.adminUser.create({
    data: {
      username,
      passwordHash: await hashPassword(password),
    },
  });
}

// Creates the developer account from DEV_ADMIN_USERNAME / DEV_ADMIN_PASSWORD when both are set
// and no such user exists. Never overwrites an existing account or password.
export async function ensureDeveloperAdmin(): Promise<void> {
  const username = process.env.DEV_ADMIN_USERNAME?.trim();
  const password = process.env.DEV_ADMIN_PASSWORD;
  if (!username || !password) {
    return;
  }

  const db = getPrisma();
  const existing = await db.adminUser.findUnique({ where: { username } });
  if (existing) {
    return;
  }

  await db.adminUser.create({
    data: { username, passwordHash: await hashPassword(password), role: "developer" },
  });
}

// Returns the account's role when the login is valid, otherwise null.
export async function validateAdminLogin(
  username: string,
  password: string,
): Promise<AdminRole | null> {
  const db = getPrisma();
  const user = await db.adminUser.findUnique({ where: { username } });
  if (!user) {
    return null;
  }

  if (!(await verifyPassword(password, user.passwordHash))) {
    return null;
  }

  return user.role === "developer" ? "developer" : "admin";
}

export async function changeAdminPassword(
  username: string,
  currentPassword: string,
  nextPassword: string,
): Promise<boolean> {
  const db = getPrisma();
  const user = await db.adminUser.findUnique({ where: { username } });
  if (!user) {
    return false;
  }

  const currentMatches = await verifyPassword(currentPassword, user.passwordHash);
  if (!currentMatches) {
    return false;
  }

  await db.adminUser.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(nextPassword) },
  });

  return true;
}
