import { accountEmail } from "@financeos/core";
import { count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import { users } from "../db/schema/index.js";
import { env } from "../env.js";
import { auth } from "./auth.js";

/**
 * The first account of a new installation, from BOOTSTRAP_ADMIN_USER and
 * BOOTSTRAP_ADMIN_PASSWORD. It is created only while the database has no users,
 * so changing or removing the variables later does not touch any account.
 */
export async function bootstrapAdmin(log: (message: string) => void): Promise<boolean> {
  const login = env.BOOTSTRAP_ADMIN_USER?.trim();
  const password = env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!login || !password) return false;
  const [{ value: existing } = { value: 0 }] = await db.select({ value: count() }).from(users);
  if (existing > 0) return false;

  const email = accountEmail(login).toLowerCase();
  // Sign-in refuses such a name before it looks at the password. Stopping here leaves the
  // database empty, so correcting the variable is enough.
  if (!z.email().safeParse(email).success) {
    throw new Error(
      `BOOTSTRAP_ADMIN_USER "${login}" can't be used to sign in. Use an email address, or a username of English letters and numbers without spaces, such as "admin".`,
    );
  }
  const context = await auth.$context;
  // Past the sign-up endpoint on purpose: it may be closed, and its rules are for strangers.
  const hash = await context.password.hash(password);
  const user = await context.internalAdapter.createUser({ email, name: login.split("@")[0] ?? login, emailVerified: true }, { method: "admin" });
  try {
    await context.internalAdapter.linkAccount({ userId: user.id, providerId: "credential", accountId: user.id, password: hash });
    await db.update(users).set({ role: "admin" }).where(eq(users.id, user.id));
  } catch (error) {
    // A user without a password or the admin role would stop the next start from trying again.
    await db.delete(users).where(eq(users.id, user.id));
    throw error;
  }
  log(`Created the first admin account "${login}"`);
  if (password.length < 10) log("That password is short and easy to guess: change it in Settings after signing in");
  return true;
}
