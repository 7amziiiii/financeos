import { describe, expect, it } from "vitest";
import { LOCALES, translate } from "./i18n";

describe("legal pages", () => {
  it.each(LOCALES)("keeps the linked phrases inside their sentences (%s)", (locale) => {
    // LinkedText finds the phrase in the sentence; without a match the link disappears.
    const contact = translate(locale, "public.legal.contactPage");
    expect(translate(locale, "public.legal.privacy.p10")).toContain(contact);
    expect(translate(locale, "public.legal.terms.p11")).toContain(contact);
    expect(translate(locale, "public.legal.terms.p3a")).toContain(translate(locale, "public.legal.privacyTitle"));
  });
});
