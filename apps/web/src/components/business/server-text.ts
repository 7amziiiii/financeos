import type { MessageKey } from "@/lib/i18n";

type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

// Text the API writes itself, matched to the catalog. Anything unknown shows as it arrived.
const SENTENCES: Record<string, MessageKey> = {
  "Budget remaining ÷ average monthly cost of the last complete months": "businessUi.profile.runwayBasis",
  "No budget is set for this project.": "businessUi.profile.runwayNoBudget",
  "No complete month of spending yet.": "businessUi.profile.runwayNoMonth",
  "No spending in the recent complete months.": "businessUi.profile.runwayNoSpending",
};
const WARNINGS: Array<[RegExp, MessageKey]> = [
  [/^(\d+) receivable\(s\) have no exchange rate to (\S+) and are left out\.$/, "businessUi.profile.warnReceivables"],
  [/^(\d+) payable\(s\) have no exchange rate to (\S+) and are left out\.$/, "businessUi.profile.warnPayables"],
  [/^(\d+) recurring commitment\(s\) have no exchange rate and are left out\.$/, "businessUi.profile.warnCommitments"],
];
const GROUPS: Record<string, MessageKey> = {
  operating: "businessUi.profile.groupOperating",
  development: "businessUi.profile.groupDevelopment",
  ai_api: "businessUi.profile.groupAiApi",
  hosting: "businessUi.profile.groupHosting",
  marketing: "businessUi.profile.groupMarketing",
  payroll: "businessUi.profile.tabPayroll",
  other: "businessUi.profile.groupOther",
};

export function projectNote(text: string, t: Translate): string {
  const key = SENTENCES[text];
  if (key) return t(key);
  for (const [pattern, warning] of WARNINGS) {
    const match = pattern.exec(text);
    if (match) return t(warning, { count: match[1] ?? "", currency: match[2] ?? "" });
  }
  return text;
}

export function costGroupLabel(group: string, label: string, t: Translate): string {
  const key = GROUPS[group];
  return key ? t(key) : label;
}

/** A category's own name, or the placeholder for records without one. */
export function categoryName(row: { categoryId: string | null; name: string }, t: Translate): string {
  return row.categoryId === null ? t("shell.form.uncategorized") : row.name;
}

/** A payee's own name; the API's stand-in when a payment names no one. */
export function payeeName(row: { counterpartyId: string | null; name: string }, t: Translate): string {
  if (row.counterpartyId !== null) return row.name;
  if (row.name === "Unknown vendor") return t("businessUi.profile.unknownVendor");
  return row.name === "Unknown" ? t("businessUi.profile.unknownPayee") : row.name;
}
