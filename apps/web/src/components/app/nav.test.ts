import { describe, expect, it } from "vitest";
import { translate } from "../../lib/i18n";
import { destinations, SECTIONS, translateNavLabel } from "./nav";

describe("navigation labels", () => {
  it("has Arabic for every page, tab and group the menu, tabs and command palette show", () => {
    const shown = [...destinations("business"), ...destinations("personal")].flatMap((item) => [item.title, item.group]);
    const names = new Set([...shown, ...SECTIONS.map((section) => section.title)]);
    const untranslated = [...names].filter((name) => translateNavLabel(name, (key) => translate("ar-PS", key)) === name);
    expect(untranslated).toEqual([]);
  });
});
