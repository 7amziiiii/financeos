import { describe, expect, it } from "vitest";
import type { ImportUpload } from "@/lib/api/types/integrations";
import { keepChoices } from "./import-sheet";

const upload: ImportUpload = {
  batch: {
    id: "sheet-2",
    filename: "bank.xlsx",
    format: "xlsx",
    status: "uploaded",
    fileId: null,
    accountId: null,
    accountName: null,
    headers: ["Posted", "Text", "Value"],
    mapping: {},
    options: { sheet: "Transactions" },
    totalRows: 3,
    validRows: 0,
    invalidRows: 0,
    duplicateRows: 0,
    importedRows: 0,
    error: null,
    createdAt: "2026-09-10T00:00:00Z",
    completedAt: null,
  },
  suggestedMapping: { date: "Posted", amount: "Value" },
  suggestedOptions: { dateFormat: "MM/DD/YYYY", amountSign: "negative_is_expense", skipRows: 0 },
  sampleRows: [],
  detected: { headerRow: 1, delimiter: null, sheet: "Transactions", sheets: ["Summary", "Transactions"], sameFileAs: null },
};

describe("choosing another sheet", () => {
  it("keeps what is about the account and leaves the columns and dates to the new sheet", () => {
    const kept = keepChoices(upload, { accountId: "acc", currency: "ILS", categoryId: "cat", projectId: "" });
    expect(kept.batch.accountId).toBe("acc");
    expect(kept.batch.options).toEqual({ sheet: "Transactions", defaultCurrency: "ILS", defaultCategoryId: "cat" });
    expect(kept.batch.mapping).toEqual({});
    expect(kept.suggestedMapping).toEqual({ date: "Posted", amount: "Value" });
    expect(kept.suggestedOptions.dateFormat).toBe("MM/DD/YYYY");
  });

  it("keeps nothing when nothing was chosen", () => {
    expect(keepChoices(upload, { accountId: "", currency: "", categoryId: "", projectId: "" })).toEqual(upload);
  });
});
