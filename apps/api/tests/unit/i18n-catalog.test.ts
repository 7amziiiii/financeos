import { describe, expect, it } from "vitest";
import { localizeCatalog } from "../../src/i18n/catalog.ar.js";

describe("catalog copy", () => {
  it("translates built-in sentences in display fields only", () => {
    const at = new Date(0);
    const out = localizeCatalog({ items: [{ name: "Custom API", id: "Custom API", note: "my own words", at }] });
    expect(out).toEqual({ items: [{ name: "واجهة API مخصصة", id: "Custom API", note: "my own words", at }] });
  });
});
