import { minorToInput, parseMoneyInput } from "@financeos/core";

type Saved = {
  amount: number;
  currency: string;
  accountId: string | null;
  toAccountId: string | null;
  accountAmount: number | null;
  toAccountAmount: number | null;
};
type Current = { amount: string; currency: string; accountId: string; toAccountId: string };

/**
 * What a saved transaction was charged and what arrived, as input text in each
 * account's own currency. They hold only while the amount, currency and
 * accounts are the saved ones; after a change the fields start empty again.
 */
export function savedAmounts(saved: Saved | null | undefined, form: Current, accounts: Array<{ id: string; currency: string }>) {
  const none = { accountAmount: "", toAccountAmount: "" };
  if (!saved || form.currency !== saved.currency || form.accountId !== saved.accountId) return none;
  if (parseMoneyInput(form.amount, form.currency) !== saved.amount) return none;
  const text = (minor: number | null, accountId: string | null) => {
    const currency = accounts.find((account) => account.id === accountId)?.currency;
    return minor && currency ? minorToInput(minor, currency) : "";
  };
  return {
    accountAmount: text(saved.accountAmount, saved.accountId),
    toAccountAmount: form.toAccountId === saved.toAccountId ? text(saved.toAccountAmount, saved.toAccountId) : "",
  };
}
