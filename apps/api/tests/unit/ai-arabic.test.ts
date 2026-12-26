import { throwError } from "rxjs";
import { describe, expect, it } from "vitest";
import { conflict } from "../../src/common/errors.js";
import { anomalyArabic } from "../../src/i18n/anomaly.ar.js";
import { asksInArabic, parseEntryText, parseQuestionText, unreadInNote } from "../../src/modules/ai/arabic.js";
import { normalizeCurrency } from "../../src/modules/ai/capture/normalize.js";
import { LocalizeAiInterceptor, localizeAi } from "../../src/modules/ai/i18n.ar.js";
import { onlyKnownNumbers } from "../../src/modules/ai/narrative.js";
import { rememberRequest, replyTo, suggestions } from "../../src/modules/copilot/copilot.service.js";
import { AR, arActionError, arAnswer, arFactValue, arPeriod, arQueryLabel, arResultLabel } from "../../src/modules/copilot/i18n.ar.js";

const today = "2026-12-25";
const entry = (text: string) => parseEntryText(text, { today, defaultCurrency: "BDT" });
const ask = (text: string) => parseQuestionText(text, today);

describe("Arabic notes", () => {
  it("reads the examples the capture page offers", () => {
    expect(entry("دفعت 35 شيكل نقدًا للغداء")).toMatchObject({
      type: "expense",
      amount: 3500,
      currency: "ILS",
      accountHint: "cash",
      categoryHint: "Restaurants",
    });
    expect(entry("دفعت 20 USD لاشتراك ChatGPT من Amex")).toMatchObject({ type: "expense", amount: 2000, currency: "USD", merchant: "ChatGPT" });
    expect(entry("استلمت راتب 4500 ILS")).toMatchObject({
      type: "income",
      direction: "in",
      amount: 450000,
      currency: "ILS",
      categoryHint: "Salary",
      merchant: null,
    });
  });

  it("reads Arabic digits, thousands and dates", () => {
    expect(entry("اشتريت ملابس بمبلغ ١٬٢٥٠٫٥٠ أمس")).toMatchObject({ amount: 125050, date: "2026-12-24", categoryHint: "Shopping" });
    expect(entry("دفعت 15 ألف إيجار اليوم")).toMatchObject({ amount: 1_500_000, date: today, categoryHint: "Rent" });
  });

  it("reads the written form of thousand and million", () => {
    expect(entry("دفعت 15 ألفاً ايجار").amount).toBe(1_500_000);
    expect(entry("اشتريت بيت بمبلغ 2 مليوناً").amount).toBe(200_000_000);
    expect(entry("دفعت 15 ألفًا شيكل ايجار")).toMatchObject({ amount: 1_500_000, currency: "ILS" });
  });

  it("reads the amount beside the shekel word, not a bigger number", () => {
    expect(entry("دفعت 2000 شيكل إيجار")).toMatchObject({ amount: 200_000, currency: "ILS" });
    expect(entry("دفعت 50 شيكلًا فاتورة رقم 8841")).toMatchObject({ amount: 5_000, currency: "ILS" });
    expect(entry("bought 50 eggs for 30 ILS")).toMatchObject({ amount: 3_000, currency: "ILS" });
    expect(entry("دفعت 75 شيكل (20$)")).toMatchObject({ amount: 7_500, currency: "ILS" });
    expect(entry("دفعت 20 دولار (75₪)")).toMatchObject({ amount: 2_000, currency: "USD" });
    expect(entry("دفعت 50 دينار (260 شيكل)")).toMatchObject({ amount: 50_000, currency: "JOD" });
    expect(entry("paid 50 JOD for lunch")).toMatchObject({ amount: 50_000, currency: "JOD" });
  });

  it("notices a second amount or a date it could not read", () => {
    const unread = (text: string) => unreadInNote(text, entry(text));
    expect(unread("دفعت ٥٠ للغداء و٢٠ للتاكسي")).toEqual({ amount: true, date: false });
    expect(unread("دفعت 50 للغداء قبل ٣ أيام")).toEqual({ amount: false, date: true });
    expect(unread("دفعت 50 للغداء الأسبوع الماضي")).toEqual({ amount: false, date: true });
    expect(unread("دفعت 15 ألفاً إيجار أمس")).toEqual({ amount: false, date: false });
  });

  it("leaves other languages to the core parser", () => {
    expect(entry("lunch 250 bkash")).toMatchObject({ amount: 25000, currency: "BDT", accountHint: "bkash", categoryHint: "Restaurants" });
    expect(entry("salary 4500 ILS received")).toMatchObject({ type: "income", currency: "ILS", merchant: null });
    expect(entry("Paid $20 to OpenAI").merchant).toBe("OpenAI");
  });

  it("tells a question with a number from an entry", () => {
    expect(asksInArabic("ما المستحق خلال 30 يوماً؟")).toBe(true);
    expect(asksInArabic("كم دفعت في آذار 2026")).toBe(true);
    expect(asksInArabic("دفعت 1,200 ثمن البقالة اليوم")).toBe(false);
    expect(asksInArabic("ماء 20")).toBe(false);
  });
});

describe("Arabic questions", () => {
  it("answers every question the copilot itself suggests", () => {
    const offered = [...suggestions("personal", "ar"), ...suggestions("business", "ar"), ...Object.values(AR.followUps).flat()];
    expect(offered.filter((question) => ask(question).intent === "unknown")).toEqual([]);
    expect(suggestions("personal", "ar").map((q) => ask(q).intent)).toEqual(["spending", "top_categories", "upcoming", "net_worth", "forecast"]);
    expect(suggestions("business", "ar").map((q) => ask(q).intent)).toEqual(["spending", "projects", "upcoming", "receivables", "spending"]);
  });

  it("reads the period", () => {
    expect(ask("كم أنفقت الشهر الماضي؟").range).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(ask("كم أنفقت في آذار 2026؟")).toMatchObject({ range: { from: "2026-03-01", to: "2026-03-31" }, rangeExplicit: true });
    expect(ask("كم أنفقت خلال آخر 7 أيام؟").range).toEqual({ from: "2026-12-19", to: today });
    expect(ask("ما المستحق خلال 60 يوماً؟").horizonDays).toBe(60);
    expect(ask("ما الذي تغيّر في إنفاقي هذا الشهر مقارنةً بالشهر الماضي؟")).toMatchObject({ intent: "compare", range: { from: "2026-12-01", to: today } });
  });
});

describe("Arabic copilot replies", () => {
  it("takes yes and no with Arabic punctuation and vowel marks", () => {
    expect(["نعم، احفظ", "أكّد", "أَكِّد.", "نعم من فضلك"].map(replyTo)).toEqual(["yes", "yes", "yes", "yes"]);
    expect(["لا، شكرًا", "تجاهل", "إلغاء"].map(replyTo)).toEqual(["no", "no", "no"]);
    expect(replyTo("لا أعرف كم دفعت")).toBeNull();
    expect(["yes please", "না"].map(replyTo)).toEqual(["yes", "no"]);
    // A question back ("pardon?", "save?") is not a confirmation.
    expect(["نعم؟", "أحفظها؟", "ok?"].map(replyTo)).toEqual([null, null, null]);
  });

  it("keeps a note when asked in Arabic", () => {
    expect(rememberRequest("تذكّر: يصل راتبي في الخامس من الشهر")).toBe("يصل راتبي في الخامس من الشهر");
    expect(rememberRequest("تذكر أن الإيجار من البنك")).toBe("الإيجار من البنك");
  });

  it("leaves no English in periods, labels, values and errors", () => {
    expect(arPeriod("March 2026")).toBe("في آذار 2026");
    expect(arPeriod("the last 7 days")).toBe("خلال آخر 7 أيام");
    expect(arQueryLabel("Spent · All spending")).toBe("صرفت · كل المصروف");
    expect(arQueryLabel("All income, 2026-12-01 – 2026-12-25")).toBe("كل الدخل, 2026-12-01 – 2026-12-25");
    expect(arFactValue("৳10.00 of ৳20.00 · 50%")).toBe("৳10.00 من ৳20.00 · 50%");
    expect(arFactValue("-৳10.00")).toBe("\u200E-৳10.00");
    expect(arAnswer("الفترة 2026-12-01 (-$5.00)")).toBe("الفترة 2026-12-01 (\u200E-$5.00)");
    expect(arActionError("Which account? The accounts are: Cash, City Bank. Ask the user if it isn't clear.")).toBe("من أي حساب؟ حساباتك: Cash, City Bank.");
    expect(arResultLabel("record_transaction", "Asset purchase ৳5.00")).toBe("شراء ممتلكات ৳5.00");
    expect(arResultLabel("create_account", "Income account")).toBe("Income account");
  });
});

describe("Arabic pipeline text", () => {
  it("translates our own sentences and leaves stored words alone", () => {
    expect(
      localizeAi({
        reviewReason: "Needs date, account · Check merchant",
        notes: ["Currency not shown; assumed BDT.", "Check the stamp"],
        reasons: ["Same amount", "3 days apart"],
        merchant: "Same amount",
      }),
    ).toEqual({
      reviewReason: "مطلوب: التاريخ، الحساب · راجع: المتجر أو الشخص",
      notes: ["لم تظهر العملة، فاستخدمنا BDT.", "Check the stamp"],
      reasons: ["المبلغ نفسه", "بفارق 3 أيام"],
      merchant: "Same amount",
    });
  });

  it("translates the reasons in a duplicate conflict, only for Arabic readers", async () => {
    const issues = [{ index: 0, matches: [{ reasons: ["Same day"] }] }];
    const run = (cookie: string) =>
      new Promise((resolve) =>
        new LocalizeAiInterceptor()
          .intercept({ switchToHttp: () => ({ getRequest: () => ({ headers: { cookie } }) }) } as never, {
            handle: () => throwError(() => conflict("Already recorded", "possible_duplicate", issues)),
          })
          .subscribe({ error: resolve }),
      );
    expect(await run("financeos-locale=ar-PS")).toMatchObject({
      status: 409,
      code: "possible_duplicate",
      details: [{ index: 0, matches: [{ reasons: ["اليوم نفسه"] }] }],
    });
    expect(await run("")).toMatchObject({ details: issues });
  });

  it("names an unnamed payee in Arabic", () => {
    expect(anomalyArabic("Large first payment to an unnamed payee")).toBe("أول دفعة إلى جهة بلا اسم، وهي كبيرة");
  });

  it("checks invented figures written in Arabic digits", () => {
    expect(onlyKnownNumbers("بلغ الإنفاق ١٢٥٠", ["الإنفاق: 1,250"])).toBe(true);
    expect(onlyKnownNumbers("بلغ الإنفاق ٩٩٩", ["الإنفاق: 1,250"])).toBe(false);
  });

  it("reads shekel marks", () => {
    expect(["₪", "NIS", "شيكل"].map(normalizeCurrency)).toEqual(["ILS", "ILS", "ILS"]);
  });
});
