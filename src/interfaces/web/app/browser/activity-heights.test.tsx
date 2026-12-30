// The app loads preact/compat, so the page is tested with it.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { date, euros } from "../../../../../tests/fixtures/ledger-builders";
import { EMPTY_LEDGER } from "../../../../core/portfolio/ledger";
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

// Drawn with the app's own styles: without them a month is higher than the room kept for it, and a machine that draws the
// month only as the typing starts sent the card and its rows off from two different heights.
it("keeps a filtered day while it fades, out of reach, then glides the others with their card around them", async () => {
  const days = ["2026-11-09", "2026-11-10", "2026-11-17", "2026-11-18"].map((text) => ({
    date: date(text),
    amounts: [euros(2.4), euros(7), euros(2.4), null, null] as const,
    revision: text,
  }));
  render(
    <PrivacyProvider hidden={false}>
      <ActivityView days={days} conflicts={[]} ledger={EMPTY_LEDGER} />
    </PrivacyProvider>,
    host,
  );
  [...host.querySelectorAll<HTMLElement>(".activity-show button")]
    .find((one) => one.textContent === "Expenses")
    ?.click();
  await vi.waitFor(() => {
    expect(host.querySelectorAll(".activity-day")).toHaveLength(4);
  });
  for (const animation of document.getAnimations()) animation.finish();
  await vi.waitFor(() => {
    expect(host.querySelector("[data-stepping]")).toBeNull();
  });
  const card = host.querySelector(".activity-list");
  if (card === null) throw new Error("no list");
  // A row out of sight takes its place without a glide.
  card.scrollIntoView();
  const search = host.querySelector('input[type="search"]') as HTMLInputElement;
  // A person has the cursor in the search before a letter arrives, which draws every month.
  search.focus({ preventScroll: true });
  search.value = "9 Nov";
  search.dispatchEvent(new Event("input", { bubbles: true }));
  await vi.waitFor(() => {
    expect(host.querySelectorAll(".activity-row.row-leaving[inert]")).toHaveLength(3);
  });
  // Every frame of the glide is read as it is drawn. Between two frames Safari's engine can answer with the height of one
  // moment and the row of another, which nobody sees.
  const room = (row: Element): number => card.getBoundingClientRect().bottom - row.getBoundingClientRect().bottom;
  const rooms: number[] = [];
  await vi.waitFor(async () => {
    await new Promise((drawn) => requestAnimationFrame(drawn));
    const [row, ...others] = host.querySelectorAll(".activity-row");
    const glides = card.getAnimations({ subtree: true }).filter((item) => !(item instanceof CSSAnimation));
    const gliding = row !== undefined && others.length === 0 && glides.length > 1;
    if (gliding) {
      const now = room(row);
      // Safari's engine gives a glide that is past its end by the clock the place it began at (`arrived`, row-glide.ts).
      const ends = glides.map(
        (one) => Number(one.startTime ?? Infinity) + Number(one.effect?.getComputedTiming().endTime),
      );
      if (performance.now() < Math.min(...ends)) rooms.push(now);
    }
    expect(rooms.length > 0 && !gliding).toBe(true);
  }, 3000);
  const last = host.querySelector(".activity-row");
  if (last === null) throw new Error("no row");
  const rest = room(last);
  expect(rest).toBeGreaterThan(0);
  // Never nearer to the edge than where it comes to rest. Safari's engine draws it up to 2px further inside on the way.
  expect(rest - Math.min(...rooms)).toBeLessThanOrEqual(1);
});
