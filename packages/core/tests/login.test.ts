import { describe, expect, it } from "vitest";
import { accountEmail } from "../src/index.ts";

describe("sign-in name", () => {
  it("turns a username into its address and leaves an email alone", () => {
    expect(accountEmail(" Admin ")).toBe("admin@financeos.local");
    expect(accountEmail("A.B@example.com")).toBe("A.B@example.com");
  });
});
