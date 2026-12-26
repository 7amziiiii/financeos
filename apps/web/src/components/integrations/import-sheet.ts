import type { ImportUpload } from "@/lib/api/types/integrations";

/** What was picked for the whole import, not for one sheet. Empty means not chosen. */
export type ImportChoices = { accountId: string; currency: string; categoryId: string; projectId: string };

/**
 * Another sheet of the same file: the account and defaults already picked stay,
 * while the columns, date format and sign come from the new sheet.
 */
export function keepChoices(upload: ImportUpload, choices: ImportChoices): ImportUpload {
  return {
    ...upload,
    batch: {
      ...upload.batch,
      accountId: choices.accountId || upload.batch.accountId,
      options: {
        ...upload.batch.options,
        ...(choices.currency ? { defaultCurrency: choices.currency } : {}),
        ...(choices.categoryId ? { defaultCategoryId: choices.categoryId } : {}),
        ...(choices.projectId ? { defaultProjectId: choices.projectId } : {}),
      },
    },
  };
}
