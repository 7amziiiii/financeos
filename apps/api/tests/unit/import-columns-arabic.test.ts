import { expect, it } from "vitest";
import { guessMapping } from "../../src/modules/integrations/imports/parse.js";

it.each(["التصنيف", "الفئة"])("recognises %s as the category column", (header) => {
  expect(guessMapping(["التاريخ", "البيان", "المبلغ", header])).toMatchObject({ category: header });
});
