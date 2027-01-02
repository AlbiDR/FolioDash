// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { type JSX, render } from "preact";
import { afterEach, expect, it } from "vitest";
import { ISIN, oneMonth } from "../../../../../../tests/fixtures/saves/outcomes";
import { EMPTY_LEDGER } from "../../../../../core/portfolio/ledger";
import { overviewFromLedger } from "../../../app/session/overview-from-ledger";
import { FundView } from "../fund-view";
import type { OverviewModel } from "../model/overview-model";
import { OverviewView } from "../overview-view";
import { ReportView } from "../reports/report-view";
import { ReportsView } from "../reports/reports-view";
import "../../../shared/tokens.css";
import "../../../shared/ui/motion/arrival.css";

// A page that fills or empties while it is open shows other blocks in the same place. Each of them arrives: one that took
// over the element of the block before it used to stand there at once, while the blocks around it rose in.
const host = document.createElement("main");
host.id = "main-content";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const EMPTY = overviewFromLedger(EMPTY_LEDGER, "recorded");
const FILLED = overviewFromLedger(oneMonth(), "recorded");
const nothing = () => undefined;

const pages: readonly (readonly [string, (model: OverviewModel) => JSX.Element])[] = [
  ["Portfolio", (model) => <OverviewView model={model} range="All" onRangeChange={nothing} />],
  ["Reports", (model) => <ReportsView model={model} />],
  ["a report", (model) => <ReportView model={model} month="2026-01" />],
  ["a fund's page", (model) => <FundView model={model} isin={ISIN} range="All" onRangeChange={nothing} />],
];

const blocks = (): Element[] => [...(host.firstElementChild?.children ?? [])];
const rising = (): Element[] =>
  document
    .getAnimations()
    .filter((animation) => (animation as CSSAnimation).animationName === "rise")
    .map((animation) => (animation.effect as KeyframeEffect).target as Element);

it.each(
  pages.flatMap(([name, page]) => [
    [name, "fills", page, EMPTY, FILLED] as const,
    [name, "empties", page, FILLED, EMPTY] as const,
  ]),
)("lets every block rise in when %s %s while it is open", async (_, __, page, before, after) => {
  render(page(before), host);
  await Promise.all(document.getAnimations().map((animation) => animation.finished));
  const old = blocks();
  expect(rising()).toEqual([]);

  render(page(after), host);
  expect(blocks().length).toBeGreaterThan(0);
  expect(blocks().filter((block) => old.includes(block))).toEqual([]);
  expect(blocks().filter((block) => !rising().includes(block))).toEqual([]);
});
