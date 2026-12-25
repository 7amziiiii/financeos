import { type AccountKind, minorToInput, parseMoneyInput } from "@financeos/core";

/** A card's opening balance is stored negative and typed as what was owed; a card in credit is typed with a minus. */
export function openingToInput(balance: number, currency: string, kind: AccountKind) {
  return minorToInput(kind === "card" ? -balance : balance, currency);
}

/** Minor units to store, or null when the text is not an amount. A leading minus is an overdrawn account. */
export function parseOpening(text: string, currency: string, kind: AccountKind): number | null {
  const amount = parseMoneyInput(text.replace(/^\s*[-\u2212]/, ""), currency);
  if (!amount) return amount;
  const negative = /^\s*[-\u2212]/.test(text);
  return negative === (kind === "card") ? amount : -amount;
}
