// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { settle } from "../../../../../tests/fixtures/saves/screen";
import { MonthsView } from "../../features/overview/months/months-view";
import { PrivacyProvider } from "../../presentation/privacy/privacy";
import "../../shared/tokens.css";
import "../styles/page-chrome.css";
import "../styles/typography-and-structure.css";
import "../styles/controls-and-charts.css";
import "../styles/tables.css";
import "../styles/forms-and-buttons.css";
import "../../features/overview/styles/summary.css";
import "../../features/overview/styles/first-run-and-months.css";
import { demoLedger } from "../demo/demo-portfolio";
import { overviewFromLedger } from "../session/overview-from-ledger";

// Where the parts of Month by month stand, with the app's own styles on the sample portfolio.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

async function show(width: number): Promise<void> {
  host.style.width = `${String(width)}px`;
  render(
    <PrivacyProvider hidden={false}>
      <MonthsView model={overviewFromLedger(demoLedger("long"), "recorded")} />
    </PrivacyProvider>,
    host,
  );
  await settle();
}

function boxOf(selector: string): DOMRect {
  const element = host.querySelector(selector);
  if (element === null) throw new Error(`Nothing matches ${selector}.`);
  return element.getBoundingClientRect();
}

it.each([992, 1153])("stands the picker right above the statement, beside the funds, at %i wide", async (width) => {
  await show(width);
  const picker = boxOf(".statement-picker");
  const statement = boxOf(".month-summary");
  const funds = boxOf(".month-funds-card");
  const compare = boxOf(".month-matrices");
  expect(statement.left).toBeCloseTo(picker.left, 0);
  expect(statement.width).toBeCloseTo(picker.width, 0);
  expect(statement.top - picker.bottom).toBeCloseTo(16, 0);
  expect(boxOf(".month-actions").top - boxOf(".statement-field select").bottom).toBeCloseTo(12, 0);
  expect(funds.top).toBeCloseTo(picker.top, 0);
  expect(funds.left - picker.right).toBeCloseTo(24, 0);
  expect(compare.top - Math.max(statement.bottom, funds.bottom)).toBeCloseTo(16, 0);
  expect(compare.width).toBeCloseTo(width, 0);
});

it("reads picker, statement, funds, comparison down one column where the page is narrow", async () => {
  await show(390);
  const tops = [".statement-picker", ".month-summary", ".month-funds-card", ".month-matrices"].map(
    (part) => boxOf(part).top,
  );
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  expect(boxOf(".month-funds-card").width).toBeCloseTo(390, 0);
});
