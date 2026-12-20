import { describe, expect, it } from "vitest";
import { formatDate, formatNumber, getLocale, getDirection, isolateText, missingTranslations, translate } from "./i18n";

describe("locale helpers", () => {
  it("normalizes unsupported values to English and exposes the right direction", () => {
    expect(getLocale("xx" )).toBe("en");
    expect(getDirection("ar-PS")).toBe("rtl");
    expect(getDirection("en")).toBe("ltr");
  });

  it("looks up Arabic messages and interpolates variables", () => {
    expect(translate("ar-PS", "common.language.current")).toBe("العربية");
    expect(translate("en", "common.greeting", { name: "Rami" })).toBe("Hello, Rami");
  });

  it("falls back to English when a translation key is absent", () => {
    expect(translate("ar-PS", "common.greeting", { name: "Rami" })).toBe("Hello, Rami");
    expect(missingTranslations("ar-PS")).toContain("common.greeting");
  });

  it("formats Arabic numbers and dates while isolating Latin financial values", () => {
    expect(formatNumber(1234, "ar-PS")).not.toBe("");
    expect(formatDate("2026-12-13T00:00:00Z", "ar-PS")).not.toBe("");
    expect(isolateText("USD 1,234.50")).toBe("\u2068USD 1,234.50\u2069");
  });
});
