import { describe, expect, it } from "vitest";
import { formatNumber, getDirection, getLocale, isolateText, missingTranslations, translate } from "./i18n";
import { arPS } from "./i18n/messages/ar-PS";

describe("Arabic locale", () => {
  it("selects the supported locale and document direction", () => {
    expect(getLocale("ar-PS")).toBe("ar-PS");
    expect(getLocale("ar")).toBe("en");
    expect(getDirection("ar-PS")).toBe("rtl");
    expect(getDirection("en")).toBe("ltr");
  });

  it("looks up Arabic copy and interpolates values", () => {
    expect(translate("ar-PS", "common.actions.save")).toBe("حفظ");
    expect(translate("en", "common.actions.save")).toBe("Save");
    expect(translate("ar-PS", "planning.budget.amount", { currency: "ILS" })).toContain("ILS");
  });

  it("isolates mixed-script identifiers and formats Arabic numbers", () => {
    expect(isolateText("ILS")).toBe("\u2068ILS\u2069");
    // 0-9 in both languages, so counts match the amounts beside them.
    expect(formatNumber(1234, "ar-PS")).not.toMatch(/[\u0660-\u0669]/);
  });

  it("has an Arabic entry for every English catalog key", () => {
    expect(missingTranslations("ar-PS")).toEqual([]);
  });

  it("does not contain damaged Arabic text", () => {
    const damaged: string[] = [];
    const walk = (value: unknown, path: string) => {
      if (typeof value === "string") {
        if (value.includes("\ufffd") || /\?{2,}/.test(value)) damaged.push(path);
      } else if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value)) walk(child, path ? `${path}.${key}` : key);
      }
    };
    walk(arPS, "");
    expect(damaged).toEqual([]);
  });
});
