import type { BudgetView } from "@/lib/api/types/planning";

/** The API sends the budget category's parent along with the budget. */
export type HeadlineBudget = Pick<BudgetView, "scope" | "period" | "categoryId"> & { categoryParentId?: string | null };

/**
 * The budgets the headline adds up. Budgets overlap (all spending contains
 * every category, a category contains its subcategories), so it is the overall
 * budget when there is one, otherwise the category budgets of one period
 * without those a parent category's budget already covers.
 */
export function headlineBudgets<T extends HeadlineBudget>(measured: T[]): T[] {
  const overall = measured.filter((b) => b.scope === "workspace").sort((a, b) => Number(b.period === "monthly") - Number(a.period === "monthly"))[0];
  if (overall) return [overall];
  const first = measured.find((b) => b.scope === "category");
  const samePeriod = measured.filter((b) => b.scope === "category" && b.period === first?.period);
  const covered = new Set(samePeriod.map((b) => b.categoryId));
  return samePeriod.filter((b) => !b.categoryParentId || !covered.has(b.categoryParentId));
}
