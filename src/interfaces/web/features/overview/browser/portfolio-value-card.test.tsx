import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { PortfolioValueCard } from "../cards/portfolio-value-card";
import type { OverviewHeadline, OverviewKpi } from "../model/overview-model";
import "../../../shared/tokens.css";
import "../styles/summary.css";

const host = document.createElement("div");
host.style.width = "358px";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const date = (text: string) => text as IsoDate;
const cents = (value: number) => value as EuroCents;

const gain: OverviewKpi = { label: "Current gain", amount: cents(375_265), percent: 0.0915, signed: true, note: "" };

/** The latest month in progress, after a complete month that lost: the drawn state of the redesign. */
const inProgress: OverviewHeadline = {
  current: { gain: cents(51_094), percent: 0.0115, date: date("2026-12-04"), since: date("2026-11-28") },
  inProgress: true,
  missingClose: null,
  previous: { gain: cents(-81_544), percent: -0.0181, date: date("2026-11-28") },
};

function show(headline: OverviewHeadline, fundCount = 4): HTMLElement {
  render(
    <PortfolioValueCard
      lastDate={date("2026-12-04")}
      value={cents(4_475_265)}
      invested={cents(4_100_000)}
      gain={gain}
      headline={headline}
      fundCount={fundCount}
    />,
    host,
  );
  return host.querySelector(".value-card") as HTMLElement;
}

const labels = (card: HTMLElement): string[] =>
  [...card.querySelectorAll(".value-ledger dt")].map((label) => label.textContent);

it("names the card with the latest statement's date and the number of funds", () => {
  expect(show(inProgress).querySelector("h2")?.textContent).toBe("Portfolio value · 4 December 2026 · 4 funds");
  expect(show(inProgress, 1).querySelector("h2")?.textContent).toBe("Portfolio value · 4 December 2026 · 1 fund");
});

it("lists net invested, total gain, the month so far and last month, a loss marked as a loss", () => {
  const card = show(inProgress);
  expect(labels(card)).toEqual(["Net invested", "Total gain", "Month so far", "Last month"]);
  const percents = [...card.querySelectorAll(".value-ledger-percent")].map((cell) => cell.textContent);
  expect(percents).toEqual(["+9,15%", "+1,15%", "\u22121,81%"]);
  const lastMonth = card.querySelectorAll(".value-ledger-month")[1] as HTMLElement;
  expect(lastMonth.querySelectorAll(".loss")).toHaveLength(2);
  expect(card.querySelector(".value-card-action")?.getAttribute("href")).toBe("#import");
});

it("starts every amount on one edge and every percentage on a second one", () => {
  const card = show(inProgress);
  const lefts = (selector: string) =>
    new Set([...card.querySelectorAll(selector)].map((cell) => Math.round(cell.getBoundingClientRect().left)));
  expect(lefts(".value-ledger-amount").size).toBe(1);
  expect(lefts(".value-ledger-percent").size).toBe(1);
  const percentRight = Math.max(
    ...[...card.querySelectorAll(".value-ledger-percent")].map((cell) => cell.getBoundingClientRect().right),
  );
  expect(percentRight).toBeLessThanOrEqual(card.getBoundingClientRect().right);
});

it("names a closed month after itself and leaves out last month", () => {
  const card = show({ ...inProgress, inProgress: false, previous: null });
  expect(labels(card)).toEqual(["Net invested", "Total gain", "December"]);
});

it("names a missing close instead of hiding it", () => {
  const card = show({ current: null, inProgress: true, missingClose: date("2026-11-01"), previous: null });
  expect(labels(card)).toEqual(["Net invested", "Total gain", "Month so far"]);
  expect(card.querySelector(".value-ledger-note")?.textContent).toBe("No close for November");
});

it("shows no month rows for a single statement", () => {
  const card = show({ current: null, inProgress: true, missingClose: null, previous: null });
  expect(labels(card)).toEqual(["Net invested", "Total gain"]);
});
