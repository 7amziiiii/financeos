import { parseMoneyInput } from "@financeos/core";

type SavedRow = { gross: number; deductions: number; currency: string; projectId: string | null; accountId: string | null };
type TypedRow = { gross: string; deductions: string; projectId: string | null; accountId: string | null };

/** What is typed in a payroll row, against what is saved for it. Posting uses only what is saved. */
export function itemEdits(saved: SavedRow, typed: TypedRow) {
  const gross = parseMoneyInput(typed.gross, saved.currency);
  const deductions = typed.deductions.trim() ? parseMoneyInput(typed.deductions, saved.currency) : 0;
  const dirty = gross !== saved.gross || deductions !== saved.deductions || typed.projectId !== saved.projectId || typed.accountId !== saved.accountId;
  const invalid = gross === null || gross <= 0 || deductions === null || deductions > gross;
  return { gross, deductions, dirty, invalid, net: invalid ? null : gross - deductions };
}

type Loaded = { data: { id: string; payrollHistory: ReadonlyArray<{ currency: string | null }> } | undefined; error: Error | null; loading: boolean };

/**
 * A salary recorded without a currency of its own is read in the employee's,
 * so the currency is fixed while there is one, and until it is known there is
 * none. The API refuses the change on the same rule.
 */
export function currencyLock(employeeId: string | null, detail: Loaded) {
  if (!employeeId) return { locked: false, fixed: false };
  // Right after switching employees, the data can still be the previous one's.
  const history = detail.data?.id === employeeId ? detail.data.payrollHistory : null;
  const fixed = Boolean(history?.some((salary) => salary.currency === null));
  return { locked: fixed || !history || detail.loading || detail.error !== null, fixed };
}

/** The rows holding unsaved changes after one of them reports; the same set when nothing changed. */
export function markRow(rows: ReadonlySet<string>, id: string, dirty: boolean): ReadonlySet<string> {
  if (rows.has(id) === dirty) return rows;
  const next = new Set(rows);
  if (dirty) next.add(id);
  else next.delete(id);
  return next;
}
