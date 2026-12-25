import { formatDay, formatMonth, latinDigitsLocale } from "@financeos/core";
import { type Locale, translate } from "../../lib/i18n";
import type { ReportSummary } from "./types";

/** The month alone for a chart axis. Arabic month names can be two words (December, January), so never cut at a space. */
export function monthTick(month: string, locale: string): string {
  return new Intl.DateTimeFormat(latinDigitsLocale(locale), { month: "short", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));
}

/** Titles are saved in English; in Arabic the same title is built from the report's kind and period. */
export function reportTitle(report: Pick<ReportSummary, "kind" | "title" | "periodStart" | "periodEnd">, locale: Locale): string {
  if (locale === "en") return report.title;
  const span = `${formatDay(report.periodStart, "medium", locale)} – ${formatDay(report.periodEnd, "medium", locale)}`;
  if (report.kind === "weekly") return `${translate(locale, "planningUi.reportsScreen.weeklyBrief")} · ${span}`;
  if (report.kind === "monthly")
    return `${translate(locale, "planningUi.reportsScreen.monthlyReport")} · ${formatMonth(report.periodStart.slice(0, 7), locale)}`;
  if (report.kind === "quarterly") return `${translate(locale, "planningUi.reportsScreen.quarterlyReview")} · ${span}`;
  return `${translate(locale, "routes.report")} · ${span}`;
}
