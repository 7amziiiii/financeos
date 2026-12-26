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

type Loaded = { data: { id: string; payrollHistory: readonly unknown[] } | undefined; error: Error | null; loading: boolean };

/**
 * Drafted and paid salaries are read in the employee's currency, so it is
 * fixed once there is one, and until it is known that there is none.
 */
export function currencyLock(employeeId: string | null, detail: Loaded) {
  if (!employeeId) return { locked: false, hasSalaries: false };
  // Right after switching employees, the data can still be the previous one's.
  const history = detail.data?.id === employeeId ? detail.data.payrollHistory : null;
  const hasSalaries = Boolean(history?.length);
  return { locked: hasSalaries || !history || detail.loading || detail.error !== null, hasSalaries };
}

/** The rows holding unsaved changes after one of them reports; the same set when nothing changed. */
export function markRow(rows: ReadonlySet<string>, id: string, dirty: boolean): ReadonlySet<string> {
  if (rows.has(id) === dirty) return rows;
  const next = new Set(rows);
  if (dirty) next.add(id);
  else next.delete(id);
  return next;
}
