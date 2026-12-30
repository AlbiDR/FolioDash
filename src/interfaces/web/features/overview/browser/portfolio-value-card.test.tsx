import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { PortfolioValueCard } from "../cards/portfolio-value-card";
import type { OverviewHeadline, OverviewNow } from "../model/overview-model";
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

/** The latest month in progress, after a complete month that lost: the drawn state of the redesign. */
const inProgress: OverviewHeadline = {
  current: { gain: cents(51_094), percent: 0.0115, date: date("2026-12-04"), since: date("2026-11-28") },
  inProgress: true,
  missingClose: null,
  previous: { gain: cents(-81_544), percent: -0.0181, date: date("2026-11-28") },
};

function show(headline: OverviewHeadline, fundCount = 4, market: OverviewNow["market"] = null): HTMLElement {
  render(
    <PortfolioValueCard
      now={{
        date: date("2026-12-04"),
        market,
        value: cents(4_475_265),
        invested: cents(4_100_000),
        gain: cents(375_265),
        gainPercent: 0.0915,
        months: [],
        yearTotals: [],
        headline,
      }}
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

it("says Market when the day is a published price's, and how many funds have one when some do not", () => {
  const title = (priced: number) => show(inProgress, 4, { priced, held: 4 }).querySelector("h2")?.textContent;
  expect(title(4)).toBe("Portfolio value · 4 December 2026 · Market · 4 funds");
  expect(title(3)).toBe("Portfolio value · 4 December 2026 · Market · 3 of 4 funds");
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

it("shows its value whole, inside the card, on a phone with large text", async () => {
  await document.fonts.load("600 16px Inter");
  const card = show(inProgress);
  try {
    // The room a card has on phones of 320 and 390px, at text sizes from 125% to 200%.
    for (const [width, size] of [
      [280, 125],
      [272, 150],
      [342, 150],
      [264, 175],
      [256, 200],
      [326, 200],
    ] as const) {
      host.style.width = `${String(width)}px`;
      document.documentElement.style.fontSize = `${String(size)}%`;
      const at = `${String(width)}px at ${String(size)}%`;
      const value = card.querySelector(".hero-value") as HTMLElement;
      expect(value.scrollWidth - value.clientWidth, `value, ${at}`).toBeLessThanOrEqual(0);
      const edge = card.getBoundingClientRect().right;
      for (const band of card.querySelectorAll(".ledger-band"))
        expect(Math.abs(band.getBoundingClientRect().right - edge), `band, ${at}`).toBeLessThan(1);
    }
  } finally {
    host.style.width = "358px";
    document.documentElement.style.removeProperty("font-size");
  }
});
