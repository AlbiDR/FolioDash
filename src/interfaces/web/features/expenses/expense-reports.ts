import {
  expenseReport,
  type ExpenseAveragingPolicy,
  type ExpenseDay,
  type ExpenseReport,
} from "../../../../core/expenses/work-expenses";
import type { IsoDate } from "../../../../core/values/iso-date";

/** The reports of a list of days. Every save and every refresh makes a new list, so an old report goes with the old one. */
const reports = new WeakMap<readonly ExpenseDay[], Map<string, ExpenseReport>>();

/**
 * The report of a year, calculated once for the same days, date and way of averaging: a year's page asks for one per
 * year on every key typed, and a draft is part of none of them.
 */
export function expenseReportFor(
  days: readonly ExpenseDay[],
  year: number,
  today: IsoDate,
  policy: ExpenseAveragingPolicy,
): ExpenseReport {
  const known = reports.get(days) ?? new Map<string, ExpenseReport>();
  reports.set(days, known);
  const key = `${String(year)} ${today} ${policy}`;
  const report = known.get(key) ?? expenseReport(days, year, today, policy);
  known.set(key, report);
  return report;
}
