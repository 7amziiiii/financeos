import { describe, expect, it } from "vitest";
import { latinDigits, parseSignedAmount } from "../../src/modules/integrations/connectors/values.js";
import { guessMapping } from "../../src/modules/integrations/imports/parse.js";
import { duplicateReasonsArabic, integrationMessageArabic, localizeIntegrationMessages } from "../../src/modules/integrations/messages.ar.js";
import { contentDisposition } from "../../src/modules/storage/files.controller.js";

describe("integration messages in Arabic", () => {
  it("translates stored messages, including the message nested in them", () => {
    expect(integrationMessageArabic("2 of 9 records could not be imported: No amount")).toBe("تعذّر استيراد 2 من 9 من السجلات: لا يوجد مبلغ");
    expect(integrationMessageArabic('Looks like "Shwapno" on 2026-09-12 (same amount, 2 days apart)')).toBe(
      "يشبه «Shwapno» بتاريخ \u20662026-09-12\u2069 (المبلغ نفسه، بفارق 2 أيام)",
    );
    expect(integrationMessageArabic("Something a bank wrote")).toBe("Something a bank wrote");
    expect(duplicateReasonsArabic(["Same transaction ID (TRX99001)", "Same day"])).toBe("معرّف المعاملة نفسه (TRX99001)، اليوم نفسه");
  });

  it("leaves names, file cells and settings as they are", () => {
    const at = new Date(0);
    const row = { name: "No amount", error: "No amount", raw: { error: "No amount" }, config: { message: "Reverted" }, at };
    expect(localizeIntegrationMessages({ items: [row] })).toEqual({ items: [{ ...row, error: "لا يوجد مبلغ" }] });
  });
});

describe("Arabic statements", () => {
  it("reads Arabic digits and separators", () => {
    expect(latinDigits("١٣/٠٩/٢٠٢٦")).toBe("13/09/2026");
    expect(parseSignedAmount("١٬٢٣٤٫٥٠", "ILS")).toBe(123_450);
    expect(parseSignedAmount("-٥٠", "ILS")).toBe(-5_000);
  });

  it("recognises Arabic column names", () => {
    expect(guessMapping(["التاريخ", "البيان", "مدين", "دائن", "الرصيد"])).toEqual({
      date: "التاريخ",
      description: "البيان",
      debit: "مدين",
      credit: "دائن",
      balance: "الرصيد",
    });
  });
});

it("keeps an Arabic file name when a file is downloaded", () => {
  expect(contentDisposition("attachment", "كشف.csv")).toBe("attachment; filename=\"_.csv\"; filename*=UTF-8''%D9%83%D8%B4%D9%81.csv");
});
