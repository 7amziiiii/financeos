import { describe, expect, it } from "vitest";
import { translateErrorMessage } from "../../src/i18n/errors.ar.js";
import { localeFromCookieHeader, normalizeLocale, pick } from "../../src/i18n/locale.js";
import { renderEmail } from "../../src/modules/system/email.service.js";

describe("locale helpers", () => {
  it("reads the financeos-locale cookie and defaults to English", () => {
    expect(localeFromCookieHeader("a=1; financeos-locale=ar-PS; b=2")).toBe("ar-PS");
    expect(localeFromCookieHeader("financeos-locale=en")).toBe("en");
    expect(localeFromCookieHeader("financeos-locale=fr")).toBe("en");
    expect(localeFromCookieHeader(undefined)).toBe("en");
    expect(normalizeLocale("ar-PS")).toBe("ar-PS");
    expect(normalizeLocale(null)).toBe("en");
    expect(pick("ar-PS", { en: "Hi", ar: "مرحباً" })).toBe("مرحباً");
    expect(pick("en", { en: "Hi", ar: "مرحباً" })).toBe("Hi");
  });
});

describe("error message translation", () => {
  it("leaves English and unknown messages untouched", () => {
    expect(translateErrorMessage("Viewers can't make changes", "en")).toBe("Viewers can't make changes");
    expect(translateErrorMessage("Some message nobody translated", "ar-PS")).toBe("Some message nobody translated");
  });

  it("translates exact messages for ar-PS", () => {
    expect(translateErrorMessage("Viewers can't make changes", "ar-PS")).toBe("المشاهدون لا يمكنهم إجراء تغييرات");
  });

  it("translates interpolated messages through patterns, keeping the captured values", () => {
    expect(translateErrorMessage("Unsupported file type image/gif", "ar-PS")).toBe("نوع الملف image/gif غير مدعوم");
    expect(translateErrorMessage("Rate limit: 120 requests a minute per key", "ar-PS")).toBe("حد الطلبات: 120 طلب في الدقيقة لكل مفتاح");
    expect(translateErrorMessage("Groceries is archived", "ar-PS")).toBe("Groceries مؤرشف");
  });
});

describe("email rendering", () => {
  it("renders English exactly as before: no dir attribute, English link label", () => {
    const { html } = renderEmail({ to: "a@example.com", subject: "S", heading: "H", paragraphs: ["P"], action: { label: "Go", url: "https://x.test/a" } });
    expect(html).toContain("<!doctype html><html><head>");
    expect(html).not.toContain('dir="rtl"');
    expect(html).toContain("Or open this link:");
  });

  it("renders Arabic as right-to-left with translated link label and flipped alignment", () => {
    const { html } = renderEmail({
      to: "a@example.com",
      locale: "ar-PS",
      subject: "S",
      heading: "H",
      paragraphs: ["P"],
      details: [{ label: "Amount", value: "10" }],
      action: { label: "Go", url: "https://x.test/a" },
      footnote: "Note",
    });
    expect(html).toContain('<html lang="ar-PS" dir="rtl">');
    expect(html).toContain("أو افتح هذا الرابط:");
    expect(html).not.toContain("Or open this link:");
    expect(html).toContain("text-align:right");
    expect(html).toContain("text-align:left");
  });
});
