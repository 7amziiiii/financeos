import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { auth } from "../../src/auth/auth.js";
import { bootstrapAdmin } from "../../src/auth/bootstrap-admin.js";
import { closeDb, db } from "../../src/db/index.js";
import { users } from "../../src/db/schema/index.js";
import { resetDatabase } from "./harness.js";

// vi.hoisted runs before the imports above, so env.ts sees the variables.
vi.hoisted(() => {
  process.env.BOOTSTRAP_ADMIN_USER = "admin";
  process.env.BOOTSTRAP_ADMIN_PASSWORD = "short-pw";
});

describe("first admin account", () => {
  beforeAll(resetDatabase);
  afterAll(closeDb);

  it("is created on an empty database, can sign in, and is not created twice", async () => {
    await expect(bootstrapAdmin(() => {})).resolves.toBe(true);
    const [user] = await db.select().from(users).where(eq(users.email, "admin@financeos.local"));
    expect(user).toMatchObject({ role: "admin", emailVerified: true });

    const signIn = await auth.api.signInEmail({ body: { email: "admin@financeos.local", password: "short-pw" }, asResponse: true });
    expect(signIn.status).toBe(200);

    await expect(bootstrapAdmin(() => {})).resolves.toBe(false);
    await expect(db.$count(users)).resolves.toBe(1);
  });
});
