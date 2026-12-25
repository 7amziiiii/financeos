import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { en } from "./i18n/messages/en";
import { arPS } from "./i18n/messages/ar-PS";

function leaves(value: unknown, prefix = "", out = new Map<string, string>()) {
  if (typeof value === "string") out.set(prefix, value);
  else if (value && typeof value === "object")
    for (const [key, child] of Object.entries(value)) leaves(child, prefix ? `${prefix}.${key}` : key, out);
  return out;
}

const english = leaves(en);
const arabic = leaves(arPS);
// `{plural}` carries the English "s", and a singular sentence can spell out "one": Arabic words both without them.
const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).filter((p) => p !== "{plural}").sort().join();
const SINGULAR = new Set(["planning.subscriptionsView.renewalOne"]);

describe("message catalogs", () => {
  it("has the same keys in both languages", () => {
    expect([...english.keys()].filter((k) => !arabic.has(k))).toEqual([]);
    expect([...arabic.keys()].filter((k) => !english.has(k))).toEqual([]);
  });

  it("keeps placeholders in step", () => {
    const bad = [...english].filter(([k, v]) => !SINGULAR.has(k) && placeholders(v) !== placeholders(arabic.get(k) ?? ""));
    expect(bad.map(([k]) => k)).toEqual([]);
  });

  it("writes Arabic copy in Arabic", () => {
    // Names, codes and symbol-only values are legitimately Latin.
    const names = new Set(["English", "City Bank", "CSV", "Excel", "PDF", "Webhook", "API", "APP", "Copilot"]);
    const bad = [...arabic].filter(([, v]) => !names.has(v) && /[A-Za-z]{2}/.test(v.replace(/\{\w+\}/g, "")) && !/[\u0600-\u06ff]/.test(v));
    expect(bad.map(([k, v]) => `${k} = ${v}`)).toEqual([]);
  });

  it("never merges two catalog files over the same key", async () => {
    for (const locale of ["en", "ar-PS"]) {
      const seen = new Map<string, string>();
      const clashes: string[] = [];
      for (const file of readdirSync(new URL(`./i18n/messages/${locale}/`, import.meta.url))) {
        const module = await import(`./i18n/messages/${locale}/${file.replace(/\.ts$/, "")}.ts`);
        for (const exported of Object.values(module)) {
          for (const key of Object.keys(exported as object)) {
            if (seen.has(key)) clashes.push(`${locale}: ${key} in ${seen.get(key)} and ${file}`);
            seen.set(key, file);
          }
        }
      }
      // Namespaced files (money, admin, ...) export their contents, nested by the root module.
      expect(clashes.filter((c) => /settings|base/.test(c))).toEqual([]);
    }
  });
});
