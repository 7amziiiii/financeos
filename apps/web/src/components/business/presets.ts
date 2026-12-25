// Shared by the server pages (to validate `?preset=`) and the range selector,
// so it lives outside any "use client" module.

export const RANGE_PRESETS = [
  { value: "all_time", labelKey: "businessUi.range.allTime" },
  { value: "this_month", labelKey: "businessUi.range.thisMonth" },
  { value: "last_month", labelKey: "businessUi.range.lastMonth" },
  { value: "this_quarter", labelKey: "businessUi.range.thisQuarter" },
  { value: "last_quarter", labelKey: "businessUi.range.lastQuarter" },
  { value: "this_year", labelKey: "businessUi.range.thisYear" },
  { value: "last_year", labelKey: "businessUi.range.lastYear" },
  { value: "last_12_months", labelKey: "businessUi.range.last12Months" },
] as const;

/** The preset from the URL when it is one we offer, else the page's default. */
export function presetFrom(raw: string | undefined, fallback: string): string {
  return RANGE_PRESETS.some((p) => p.value === raw) ? (raw as string) : fallback;
}
