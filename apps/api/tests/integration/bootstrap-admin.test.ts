import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { auth } from "../../src/auth/auth.js";
import { bootstrapAdmin } from "../../src/auth/bootstrap-admin.js";
import { closeDb, db } from "../../src/db/index.js";
import { users } from "../../src/db/schema/index.js";
import { env } from "../../src/env.js";
import { resetDatabase } from "./harness.js";

// vi.hoisted runs before the imports above, so env.ts sees the variables.
vi.hoisted(() => {
  process.env.BOOTSTRAP_ADMIN_USER = "admin";
  process.env.BOOTSTRAP_ADMIN_PASSWORD = "short-pw";
});

/** The real HTTP handler, rate limits included, from a chosen client address. */
const post = (path: string, body: unknown, ip: string) =>
  auth.handler(
    new Request(`${env.APP_URL}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: new URL(env.APP_URL).origin, "x-forwarded-for": ip },
      body: JSON.stringify(body),
    }),
  );

describe("first admin account", () => {
  beforeAll(resetDatabase);
  afterAll(closeDb);

  it("refuses a name nobody could sign in with, and leaves the database empty for the next try", async () => {
    for (const name of ["حمزة", "hamza ali", "hamza@"]) {
      env.BOOTSTRAP_ADMIN_USER = name;
      await expect(bootstrapAdmin(() => {})).rejects.toThrow(/can't be used to sign in/);
    }
    env.BOOTSTRAP_ADMIN_USER = "admin";
    await expect(db.$count(users)).resolves.toBe(0);
  });

  it("is created on an empty database, can sign in, and is not created twice", async () => {
    await expect(bootstrapAdmin(() => {})).resolves.toBe(true);
    const [user] = await db.select().from(users).where(eq(users.email, "admin@financeos.local"));
    expect(user).toMatchObject({ role: "admin", emailVerified: true });

    const signIn = await auth.api.signInEmail({ body: { email: "admin@financeos.local", password: "short-pw" }, asResponse: true });
    expect(signIn.status).toBe(200);

    await expect(bootstrapAdmin(() => {})).resolves.toBe(false);
    await expect(db.$count(users)).resolves.toBe(1);
    // A name that would be refused today never stops an installation that already has users.
    env.BOOTSTRAP_ADMIN_USER = "hamza ali";
    await expect(bootstrapAdmin(() => {})).resolves.toBe(false);
    env.BOOTSTRAP_ADMIN_USER = "admin";
  });

  it("cannot be claimed by signing up with a username address", async () => {
    for (const email of ["admin@financeos.local", "Boss@FinanceOS.local"]) {
      const response = await post("/sign-up/email", { email, name: "Stranger", password: "a long enough password" }, "198.51.100.1");
      expect(response.status).toBe(400);
    }
    await expect(db.$count(users)).resolves.toBe(1);
  });

  it("stops password guessing on one account, whatever address the guesses come from", async () => {
    const attempt = (password: string, n: number) =>
      post("/sign-in/email", { email: n % 2 ? "admin@financeos.local" : "Admin@FinanceOS.local", password }, `203.0.113.${n}`);
    // Signing in clears earlier mistakes.
    for (let n = 0; n < 5; n++) expect((await attempt("wrong", n)).status).toBe(401);
    expect((await attempt("short-pw", 5)).status).toBe(200);

    const statuses = await Promise.all(Array.from({ length: 30 }, (_, n) => attempt(`guess-${n}`, n).then((response) => response.status)));
    expect(statuses.filter((status) => status === 401)).toHaveLength(20);
    expect(statuses.filter((status) => status === 429)).toHaveLength(10);
    // Even the right password waits for the window to end.
    expect((await attempt("short-pw", 40)).status).toBe(429);
    // Other accounts are not affected.
    expect((await post("/sign-in/email", { email: "someone@example.test", password: "wrong" }, "203.0.113.99")).status).toBe(401);
  });
});
