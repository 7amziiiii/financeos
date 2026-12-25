import { describe, expect, it, vi } from "vitest";
import { mailLocale } from "../../src/auth/auth.js";
import { leftWorkspacesAr, ownedWorkspacesAr } from "../../src/modules/account/account.service.js";
import { isolateIn, renderEmail } from "../../src/modules/system/email.service.js";

// No database here: the saved settings are whatever a test says they are.
vi.mock("../../src/db/index.js", () => ({ db: { select: () => ({ from: () => ({ where: () => Promise.resolve(rows) }) }) } }));

let rows: unknown[] = [];
const saved = (next: unknown[]) => {
  rows = next;
};
const from = (cookie: string) => new Request("http://localhost/api/auth/sign-up/email", { headers: { cookie } });

describe("the language of sign-in emails", () => {
  it("follows the screen while nothing is saved, as at sign-up", async () => {
    saved([]);
    expect(await mailLocale("u", from("financeos-locale=ar-PS"))).toBe("ar-PS");
    expect(await mailLocale("u", undefined)).toBe("en");
    saved([{ preferences: { theme: "system" } }]);
    expect(await mailLocale("u", from("financeos-locale=ar-PS"))).toBe("ar-PS");
  });

  it("prefers the saved language", async () => {
    saved([{ preferences: { locale: "en" } }]);
    expect(await mailLocale("u", from("financeos-locale=ar-PS"))).toBe("en");
  });
});

describe("Arabic account emails", () => {
  it("counts workspaces in the singular, dual and plural", () => {
    expect(ownedWorkspacesAr(1)).toContain("مساحة العمل التي");
    expect(ownedWorkspacesAr(2)).toContain("مساحتَي العمل اللتين");
    expect(ownedWorkspacesAr(3)).toContain("3 مساحات عمل");
    expect(ownedWorkspacesAr(12)).toContain("12 مساحة عمل");
    expect(leftWorkspacesAr(2)).toContain("مساحتَي عمل يملكهما");
  });

  it("sets the direction inside the body, which survives clients that drop <html>", () => {
    const { html } = renderEmail({
      to: "a@example.com",
      locale: "ar-PS",
      subject: "S",
      heading: "H",
      paragraphs: ["P"],
      details: [{ label: "L", value: "V" }],
    });
    const body = html.slice(html.indexOf("<body"));
    expect(body).toContain('<td dir="rtl" style="text-align:right">');
    expect(body).toContain('<td dir="auto"');
  });

  it("isolates addresses only in right-to-left text", () => {
    expect(isolateIn("en", "123a@x.com")).toBe("123a@x.com");
    expect(isolateIn("ar-PS", "123a@x.com")).toBe("\u2068123a@x.com\u2069");
  });
});
