import { describe, expect, it } from "vitest";
import { daysAr } from "../../src/modules/wealth/copy.ar.js";

describe("overdue days in Arabic", () => {
  it("agrees with the count at each reminder milestone and beyond", () => {
    expect([1, 2, 7, 10, 11, 30, 100, 103].map(daysAr)).toEqual(["يوماً واحداً", "يومين", "7 أيام", "10 أيام", "11 يوماً", "30 يوماً", "100 يوم", "103 أيام"]);
  });
});
