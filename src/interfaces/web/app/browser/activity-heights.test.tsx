// The app loads preact/compat, so the page is tested with it.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { ActivityView } from "../../features/activity/activity-view";
import { PrivacyProvider } from "../../presentation/privacy/privacy";
import "../../shared/tokens.css";
import "../../shared/ui/drawings/icon-shapes.css";
import "../../presentation/charts/charts.css";
import "../../presentation/charts/chart-header.css";
import "../../presentation/charts/bars.css";
import "../../presentation/charts/share/pinned-share.css";
import "../../presentation/charts/chart-arrival.css";
import "../styles/shell.css";
import "../styles/page-chrome.css";
import "../styles/typography-and-structure.css";
import "../styles/controls-and-charts.css";
import "../../presentation/privacy/veil/veil.css";
import "../styles/tables.css";
import "../styles/forms-and-buttons.css";
import "../styles/review-and-your-data.css";
import "../styles/choices-and-files.css";
import "../styles/status-tags.css";
import "../styles/phone.css";
import "../styles/content-and-notices.css";
import "../styles/rows.css";
import "../styles/dialogs.css";
import "../../features/overview/styles/summary.css";
import "../../features/overview/styles/holdings-and-attention.css";
import "../../features/overview/styles/fund.css";
import "../../features/overview/styles/statement-history.css";
import "../../presentation/statement-fix/statement-fix.css";
import "../../features/overview/styles/fund-legend.css";
import "../../features/overview/styles/holdings-rows.css";
import "../../features/overview/styles/month-change.css";
import "../../features/overview/styles/returns.css";
import "../../features/overview/styles/about-data.css";
import "../../features/overview/styles/references.css";
import "../../features/overview/styles/first-run-and-months.css";
import "../../shared/ui/motion/arrival.css";
import "../../shared/ui/motion/first-open.css";
import "../../shared/ui/motion/layers.css";
import "../../shared/ui/motion/work.css";
import "../../shared/ui/motion/state-navigation.css";
import "../../shared/ui/motion/state-icons.css";
import "../../shared/ui/motion/state-icon-turns.css";
import "../../shared/ui/motion/state-charts.css";
import "../../shared/ui/motion/state-content.css";
import "../../shared/ui/motion/statement-history.css";
import "../../shared/ui/motion/state-fields.css";
import "../../shared/ui/motion/state-controls.css";
import "../../shared/ui/control-feedback.css";
import "../../shared/controls/actions/press-reach.css";
import "../../shared/ui/motion/screens.css";
import "../styles/controls-compact.css";
import { demoLedger } from "../demo/demo-portfolio";

const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
afterEach(() => {
  render(null, host);
});

it("keeps the exact height of a month's rows before they are drawn, so nothing moves when they are", async () => {
  render(
    <PrivacyProvider hidden={false}>
      <ActivityView days={[]} conflicts={[]} ledger={demoLedger("typical")} />
    </PrivacyProvider>,
    host,
  );
  const groups = [...host.querySelectorAll<HTMLElement>(".activity-list .list-group")];
  expect(groups.length).toBeGreaterThan(20);
  const heights = (): number[] => groups.map((group) => group.getBoundingClientRect().height);
  // Undrawn, a group has only the height that was counted for it.
  for (const group of groups) group.style.contentVisibility = "hidden";
  const kept = heights();
  for (const group of groups) group.style.contentVisibility = "visible";
  await vi.waitFor(() => {
    heights().forEach((height, index) => {
      expect(Math.abs(height - (kept[index] ?? 0))).toBeLessThan(0.25);
    });
  });
});
