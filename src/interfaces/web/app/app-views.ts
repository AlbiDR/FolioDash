import type { ImportPreparer } from "../../../applications/import/import-model";
import { onDemandView } from "../shared/ui/on-demand-view";
import type { Route } from "./routes";

export const ReportsView = onDemandView(
  async () => (await import("../features/overview/reports/reports-view")).ReportsView,
);
export const ReportView = onDemandView(
  async () => (await import("../features/overview/reports/report-view")).ReportView,
);
export const FundView = onDemandView(async () => (await import("../features/overview/fund-view")).FundView);
export const ExpensesView = onDemandView(async () => (await import("../features/expenses/expenses-view")).ExpensesView);
export const ActivityView = onDemandView(async () => (await import("../features/activity/activity-view")).ActivityView);
export const CheckpointsView = onDemandView(
  async () => (await import("../features/checkpoints/checkpoints-view")).CheckpointsView,
);
export const ExpenseDataTools = onDemandView(
  async () => (await import("../features/expenses/expense-data-tools")).ExpenseDataTools,
);
export const AccountView = onDemandView(async () => (await import("../features/account/account-view")).AccountView);
export const PricesPanel = onDemandView(
  async () => (await import("../features/account/prices/prices-panel")).PricesPanel,
);
export const DemoModeRow = onDemandView(
  async () => (await import("../features/account/sections/demo-mode-row")).DemoModeRow,
);
export const HistoryView = onDemandView(async () => (await import("../features/history/history-view")).HistoryView);
export const ImportView = onDemandView(async () => (await import("../features/import/import-view")).ImportView);
export const prepareImport: ImportPreparer = async (file) => {
  try {
    return await (await import("./session/import-preparer")).prepareImport(file);
  } catch {
    return {
      status: "unreadable-file",
      message: "The import tools or file could not be loaded. Check your connection, then select the file again.",
    };
  }
};

type Loadable = Pick<typeof ReportsView, "load" | "loaded">;

/** What each page needs beyond the startup file, in the order the pages load in the background. Portfolio needs nothing. */
const PAGE_VIEWS: Readonly<Record<Route["name"], readonly Loadable[]>> = {
  overview: [],
  fund: [FundView],
  reports: [ReportsView],
  report: [ReportView],
  expenses: [ExpensesView],
  activity: [ActivityView],
  import: [ImportView, HistoryView],
  history: [ImportView, HistoryView],
  connection: [AccountView, ExpenseDataTools, DemoModeRow],
  checkpoints: [CheckpointsView],
};

/** The page's views on their way, or null when the page can be drawn at once. It never rejects: the page says what failed. */
export function pageLoading(name: Route["name"]): Promise<unknown> | null {
  const missing = PAGE_VIEWS[name].filter((view) => !view.loaded());
  return missing.length === 0 ? null : Promise.allSettled(missing.map((view) => view.load()));
}

export const backgroundViews: readonly Loadable[] = [...new Set(Object.values(PAGE_VIEWS).flat())];
