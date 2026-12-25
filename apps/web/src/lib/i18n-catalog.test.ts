import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { arPS } from "./i18n/messages/ar-PS";
import { en } from "./i18n/messages/en";

function leaves(value: unknown, prefix = "", out = new Map<string, string>()) {
  if (typeof value === "string") out.set(prefix, value);
  else if (value && typeof value === "object") for (const [key, child] of Object.entries(value)) leaves(child, prefix ? `${prefix}.${key}` : key, out);
  return out;
}

const english = leaves(en);
const arabic = leaves(arPS);
// `{plural}` carries the English "s", and a singular sentence can spell out "one": Arabic words both without them.
const placeholders = (text: string) =>
  (text.match(/\{\w+\}/g) ?? [])
    .filter((p) => p !== "{plural}")
    .sort()
    .join();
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
    const names = new Set(["English", "City Bank", "CSV", "Excel", "PDF", "Webhook", "API", "APP", "Copilot", "INV-001"]);
    const bad = [...arabic].filter(([, v]) => !names.has(v) && /[A-Za-z]{2}/.test(v.replace(/\{\w+\}/g, "")) && !/[\u0600-\u06ff]/.test(v));
    expect(bad.map(([k, v]) => `${k} = ${v}`)).toEqual([]);
  });

  it("never merges two root-level catalogs over the same key", async () => {
    // Only these files are spread into the root object; the others are nested under their own name.
    const spread = ["base", "settings", "settings-detail"];
    for (const locale of ["en", "ar-PS"]) {
      const keys: string[] = [];
      for (const file of spread) {
        const module = await import(`./i18n/messages/${locale}/${file}.ts`);
        for (const exported of Object.values(module)) keys.push(...Object.keys(exported as object));
      }
      expect(keys.filter((key, index) => keys.indexOf(key) !== index)).toEqual([]);
    }
  });

  it("keeps Arabic out of the English copy and out of components", () => {
    const arabicLetter = /[\u0621-\u064a]/;
    expect([...english].filter(([k, v]) => k !== "common.language.arabic" && arabicLetter.test(v)).map(([k]) => k)).toEqual([]);
    // Text written straight into a component shows in both languages.
    const root = new URL("../", import.meta.url);
    const hardcoded = readdirSync(new URL("components/", root), { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".tsx"))
      .filter((file) => arabicLetter.test(readFileSync(new URL(`components/${file.replaceAll("\\", "/")}`, root), "utf8")));
    expect(hardcoded).toEqual([]);
  });
});
