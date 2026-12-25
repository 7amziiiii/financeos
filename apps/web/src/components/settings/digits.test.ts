import { describe, expect, it } from "vitest";
import { latinDigits, parseReminderDays } from "./digits";

describe("numbers typed on an Arabic keyboard", () => {
  it("reads Arabic digits, decimals and thousands", () => {
    expect(latinDigits("٥٠٬٠٠٠٫٢٥")).toBe("50,000.25");
    expect(latinDigits("50,000.25")).toBe("50,000.25");
  });

  it("accepts the reminder list as the Arabic hint writes it", () => {
    expect(parseReminderDays("45، 30، 7، 1، 0")).toEqual([45, 30, 7, 1, 0]);
    expect(parseReminderDays("٧، ٣٠, 7")).toEqual([30, 7]);
    expect(parseReminderDays("7, soon")).toBeNull();
    expect(parseReminderDays("400")).toBeNull();
  });
});
