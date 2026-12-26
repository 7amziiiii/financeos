import { describe, expect, it } from "vitest";
import { createPool } from "../../src/db/index.js";

describe("database pool", () => {
  it("survives the database dropping an idle connection", async () => {
    const pool = createPool("postgres://nobody@127.0.0.1:1/none");
    // node-postgres reports this on the pool; with no listener it ends the process.
    expect(() => pool.emit("error", new Error("terminating connection due to administrator command"))).not.toThrow();
    await pool.end();
  });
});
