import { minorToInput } from "@financeos/core";

export type SaleMode = "sold" | "disposed";

/**
 * What the sell dialog starts from in each mode. A sale starts at the asset's
 * current value, paid into an account; something thrown away brought in
 * nothing unless the person says otherwise.
 */
export function saleDefaults(mode: SaleMode, asset: { currentValue: number; currency: string }): { amount: string; intoAccount: boolean } {
  return mode === "sold" ? { amount: minorToInput(asset.currentValue, asset.currency), intoAccount: true } : { amount: "", intoAccount: false };
}
