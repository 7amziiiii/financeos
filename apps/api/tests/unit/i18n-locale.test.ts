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
    expect(translateErrorMessage("Viewers can't make changes", "ar-PS")).toBe("أنت مشاهد فقط، ولا يمكنك تغيير شيء");
  });

  it("translates interpolated messages through patterns, keeping the captured values", () => {
    expect(translateErrorMessage("Unsupported file type image/gif", "ar-PS")).toBe("نوع الملف image/gif غير مدعوم");
    expect(translateErrorMessage("Rate limit: 120 requests a minute per key", "ar-PS")).toBe("طلبات كثيرة. الحد لكل مفتاح في الدقيقة: 120");
    expect(translateErrorMessage("Category not found", "ar-PS")).toBe("التصنيف غير موجود");
    expect(translateErrorMessage("Account not found in this workspace", "ar-PS")).toBe("هذا الحساب غير موجود في هذا الدفتر");
    expect(translateErrorMessage("Widget not found", "ar-PS")).toBe("Widget not found");
    expect(translateErrorMessage("An asset purchase cannot be money in", "ar-PS")).toBe("لا يمكن أن يكون شراء الممتلكات مالاً داخلاً");
    expect(translateErrorMessage("No USD→ILS exchange rate for 2026-12-01. Add one in Settings → Currency, or enter the converted amount.", "ar-PS")).toBe(
      "لا يوجد سعر صرف من USD إلى ILS بتاريخ 2026-12-01. أضفه من الإعدادات ← العملة، أو أدخل المبلغ بعد التحويل.",
    );
    expect(translateErrorMessage("Laptop is already sold", "ar-PS")).toBe("سبق أن سجّلت بيع Laptop");
    expect(translateErrorMessage("Your Free plan includes 2 workspaces. Upgrade your plan to create more.", "ar-PS")).toBe(
      "عدد الدفاتر في باقة Free: 2. انتقل إلى باقة أكبر لتضيف المزيد.",
    );
    expect(translateErrorMessage("Groceries is archived", "ar-PS")).toBe("Groceries مخفي");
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
