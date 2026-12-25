import { describe, expect, it } from "vitest";
import { localizeCatalog } from "../../src/i18n/catalog.ar.js";

describe("catalog copy", () => {
  it("translates built-in sentences in display fields only", () => {
    const at = new Date(0);
    const out = localizeCatalog({ items: [{ name: "Custom API", id: "Custom API", note: "my own words", at }] });
    expect(out).toEqual({ items: [{ name: "جلب من برنامجك (API)", id: "Custom API", note: "my own words", at }] });
  });

  it("translates provider problems and test results, keeping names and the provider's words", () => {
    expect(
      localizeCatalog({
        unavailableReason: "No API key for DeepSeek. Add it in Admin → AI or set DEEPSEEK_API_KEY on the server.",
        saved: { bucket: "The test failed" },
        checks: [
          { name: "text", ok: true, message: "Answered: “The test failed”" },
          { name: "json", ok: false, message: "The AI provider failed (HTTP 500)" },
          { name: "write", ok: false, message: "something the provider said" },
        ],
        copy: { error: "receipt.png: The file isn't in the bucket any more." },
      }),
    ).toEqual({
      unavailableReason: "لا يوجد مفتاح لخدمة DeepSeek. أضفه من الإدارة ← الذكاء الاصطناعي، أو ضعه في DEEPSEEK_API_KEY على الخادم.",
      saved: { bucket: "The test failed" },
      checks: [
        { name: "text", ok: true, message: "الجواب: «The test failed»" },
        { name: "json", ok: false, message: "حدث خطأ في خدمة الذكاء الاصطناعي (HTTP 500)" },
        { name: "write", ok: false, message: "something the provider said" },
      ],
      copy: { error: "receipt.png: الملف لم يعد موجودًا في مكان التخزين." },
    });
  });
});
