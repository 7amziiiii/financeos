import { describe, expect, it } from "vitest";
import { extractAmount, parseEntry, unreadParts } from "../src/index.ts";

const today = "2026-12-26";
const entry = (text: string) => parseEntry(text, { today, defaultCurrency: "ILS" });
const unread = (text: string) => unreadParts(text, entry(text));

describe("shekel amounts", () => {
  it("reads an amount between 1900 and 2099 as money when shekels mark it", () => {
    for (const text of ["rent 2000 ILS cash", "paid ₪2000 rent", "paid 2000₪ rent", "paid 2000 NIS rent", "paid 2000 shekels rent", "دفعت 2000 شيكل ايجار"])
      expect([text, entry(text).amount]).toEqual([text, 200_000]);
  });

  it("prefers the figure beside the shekel mark over a quantity, an invoice number or a balance", () => {
    expect(entry("bought 50 eggs for 30 ILS").amount).toBe(3_000);
    expect(entry("اشتريت 50 بيضة ب 30 شيكل").amount).toBe(3_000);
    expect(entry("paid 50 ils invoice 8841").amount).toBe(5_000);
    expect(entry("دفعت 50 شيكل فاتورة رقم 8841").amount).toBe(5_000);
    expect(entry("₪50 for room 204").amount).toBe(5_000);
    expect(entry("دفعت 120 شيكل بنزين رصيد 3400").amount).toBe(12_000);
    expect(entry("دفعت 50 دولار فاتورة رقم 8841").amount).toBe(5_000);
    expect(entry("دفعت 50 دينارا فاتورة رقم 8841").amount).toBe(5_000);
  });

  it("does not find a currency inside another word or in front of the next price", () => {
    expect(extractAmount("bought pencils 3 for 40")?.value).toBe(40);
    expect(extractAmount("bought 5 $20 cards")?.value).toBe(20);
  });

  it("skips an Arabic balance or fee only when another amount is there", () => {
    expect(entry("دفعت 120 بنزين رصيدك 3400").amount).toBe(12_000);
    expect(entry("شحن رصيد 20 شيكل").amount).toBe(2_000);
    expect(entry("دفعت رسوم 500").amount).toBe(50_000);
  });

  it("does not take a day, an hour or a payment number for the amount", () => {
    for (const text of [
      "paid 5 for coffee on 20 Dec 2026",
      "paid 5 for coffee on Dec 20",
      "paid 5 for coffee on the 24th",
      "paid 5 for coffee 10 days ago",
      "paid 5 for lunch at 7 pm",
      "paid 5 for lunch ref 88412345",
      "دفعت 5 للقهوة 20 كانون الاول",
      "دفعت 5 للغداء الساعة 7",
    ])
      expect([text, entry(text).amount]).toEqual([text, 500]);
    // Nothing else could be the amount, and 50 is no day of a month.
    expect(entry("paid rent march 20").amount).toBe(2_000);
    expect(entry("paid 50 march rent and 20 taxi").amount).toBe(5_000);
  });

  it("reads a price after a word that ends in fee", () => {
    expect(entry("bought coffee 20").amount).toBe(2_000);
    expect(entry("paid lunch 15 and coffee 20 ILS").amount).toBe(2_000);
    expect(entry("paid 500 tk, fee 20").amount).toBe(50_000);
  });

  it("names the currency", () => {
    expect(parseEntry("paid 50 shekels for lunch", { today, defaultCurrency: "USD" }).currency).toBe("ILS");
    // The amount and its currency come from the same figure, whichever is written first.
    expect(parseEntry("paid 75 ILS ($20) for lunch", { today, defaultCurrency: "ILS" })).toMatchObject({ currency: "ILS", amount: 7_500 });
    expect(parseEntry("paid $20 (75 ILS) for lunch", { today, defaultCurrency: "ILS" })).toMatchObject({ currency: "USD", amount: 2_000 });
  });
});

describe("what a note says that the parser did not read", () => {
  it("notices a second amount", () => {
    expect(unread("paid 500 for lunch and 200 for taxi")).toEqual({ amount: true, date: false });
    expect(unread("paid 500 ILS for lunch and 200 for taxi")).toEqual({ amount: true, date: false });
    // One that looks like a year, one after the word "fee", and one smaller than a quantity.
    expect(unread("paid 500 rent and 2000 for furniture")).toEqual({ amount: true, date: false });
    expect(unread("paid school fee 500 and taxi 200")).toEqual({ amount: true, date: false });
    expect(unread("دفعت رسوم 500 و 200 تاكسي")).toEqual({ amount: true, date: false });
    expect(unread("paid 5 for 500ml milk")).toEqual({ amount: true, date: false });
  });

  it("notices a date in words", () => {
    for (const text of [
      "paid 50 for lunch 3 days ago",
      "paid 50 for lunch last Friday",
      "paid 50 for dinner last night",
      "paid 50 ILS for lunch on 20 Dec",
      "paid 50 for lunch on Dec 20",
      "paid 50 for lunch on the 5th",
      "paid 50 for lunch 20/12",
      "paid 50 for lunch 31/02/2026",
      "paid 50 for lunch 2026/12/20",
      "paid 50 for lunch 20-Dec-2026",
      "paid 50 for lunch last fri",
      "paid 50 for lunch last weekend",
      "دفعت 50 للغداء قبل 3 ايام",
      "دفعت 50 للغداء يوم الجمعة",
      "دفعت 50 للغداء 20 كانون الاول",
    ])
      expect([text, unread(text)]).toEqual([text, { amount: false, date: true }]);
  });

  it("leaves a plain note alone", () => {
    for (const text of [
      "Paid 1200 tk at Star Kabab today with bkash",
      "spent $20 on ChatGPT Plus",
      "paid 50 for lunch, you may ask me",
      "paid 50 for lunch today, 26 Dec 2026",
      "paid 500 rent in 2026",
      "paid 500 rent for December 2026",
      "Cash Out Tk 500.00 successful. Fee Tk 9.25. Balance Tk 3,750.00. TrxID 8841234567",
      "You have paid Tk 1,250.00 to Star Kabab. Fee Tk 0.00. Balance Tk 3,750.00. TrxID BGH7K2L9QX at 26/09/2026 13:45",
      "دفعت 35 شيكل نقدا للغداء",
    ])
      expect([text, unread(text)]).toEqual([text, { amount: false, date: false }]);
  });
});
