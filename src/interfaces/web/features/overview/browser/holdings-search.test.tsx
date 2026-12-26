// The app loads preact/compat, so the page is tested with it.
import "preact/compat";
import { render, type JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { date, euros } from "../../../../../../tests/fixtures/ledger-builders";
import type { HoldingsSort } from "../model/holdings-sort";
import type { OverviewFund } from "../model/overview-model";
import { HoldingsCard } from "../overview-holdings";
import "../../../shared/tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/typography-and-structure.css";
import "../../../app/styles/page-chrome.css";
import "../../../app/styles/rows.css";
import "../../../app/styles/controls-and-charts.css";
import "../../../presentation/cards/fund-card.css";
import "../styles/holdings-rows.css";
import "../../../shared/ui/motion/layers.css";
import "../../../shared/ui/motion/state-content.css";
import "../../../shared/ui/motion/state-fields.css";
import "../../../shared/ui/motion/screens.css";

// A search or another order changes the Holdings card on one clock: nothing appears, goes or jumps in one frame.
const host = document.createElement("div");
host.className = "shell";
host.style.width = "358px";
document.body.append(host);
beforeEach(() => {
  render(<Card />, host);
});
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const funds: readonly OverviewFund[] = ["A", "B", "C", "D", "E", "F", "G", "H"].map((letter) => ({
  isin: `XSDEMOF${letter}0000`,
  name: `Demo Fund ${letter}`,
  fullName: `Demo Fund ${letter}`,
  status: "active",
  values: [],
  netInvested: [],
  latest: {
    value: euros(1100),
    netInvested: euros(1000),
    gain: euros(100),
    closedGain: euros(0),
    openGain: euros(100),
    gainPercent: 0.1,
    monthlyGain: null,
    monthlyGainPercent: null,
    share: 0.125,
  },
}));

function Card(): JSX.Element {
  const [text, setText] = useState("");
  const [sort, setSort] = useState<HoldingsSort | null>(null);
  return (
    <HoldingsCard
      funds={funds}
      dates={[date("2026-11-15")]}
      held={funds}
      listedFunds={funds.filter((fund) => fund.name.includes(text))}
      query={text}
      fundQuery={text}
      setFundQuery={setText}
      holdingsSort={sort}
      setHoldingsSort={setSort}
      searchInput={useRef<HTMLInputElement>(null)}
      clearSearch={() => {
        setText("");
      }}
    />
  );
}

const find = (selector: string): HTMLElement => {
  const found = host.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`No ${selector}`);
  return found;
};
const card = (): HTMLElement => find(".portfolio-holdings");
const foot = (): HTMLElement => find(".recent-fund-history");
const fund = (letter: string): HTMLElement => {
  const found = [...host.querySelectorAll<HTMLElement>(".holdings-list > li")].find(
    (box) => box.querySelector(".holding-name")?.textContent === `Demo Fund ${letter}`,
  );
  if (found === undefined) throw new Error(`No fund ${letter}`);
  return found;
};
const topOf = (element: Element): number => element.getBoundingClientRect().top - card().getBoundingClientRect().top;
/** How far the last row stands above the lower edge of the card. */
const footGap = (): number => card().getBoundingClientRect().bottom - foot().getBoundingClientRect().bottom;
const strength = (element: Element): number => Number.parseFloat(getComputedStyle(element).opacity);
/** Holds every movement at one moment of its time. */
function hold(time: number): void {
  for (const animation of host.getAnimations({ subtree: true })) {
    animation.pause();
    animation.currentTime = time;
  }
}
async function search(text: string): Promise<void> {
  const field = find("#fund-search") as HTMLInputElement;
  field.value = text;
  field.dispatchEvent(new Event("input", { bubbles: true }));
  await Promise.resolve();
}
/** Until nothing moves and what left is gone. */
async function rest(): Promise<void> {
  await vi.waitFor(() => {
    for (const animation of host.getAnimations({ subtree: true })) animation.finish();
    expect(host.querySelector(".row-leaving")).toBeNull();
    expect(host.getAnimations({ subtree: true })).toHaveLength(0);
  });
}
/** Two frames, so the observers have seen the card at rest. */
const seen = (): Promise<unknown> =>
  new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done))));

async function start(): Promise<void> {
  await seen();
  await rest();
  await seen();
}

it("moves the fund that stays, the card's edge and its last row together from the first frame of a search", async () => {
  await start();
  const [height, gap, place, first] = [card().offsetHeight, footGap(), topOf(fund("C")), topOf(fund("A"))];
  await search("Fund C");
  hold(0);
  expect(card().offsetHeight).toBe(height);
  expect(footGap()).toBeCloseTo(gap, 0);
  expect(topOf(fund("C"))).toBeCloseTo(place, 0);
  // What leaves stands where it stood, at full strength.
  expect(topOf(fund("A"))).toBeCloseTo(first, 0);
  expect(strength(fund("A"))).toBe(1);
  hold(150);
  expect(card().offsetHeight).toBeLessThan(height - 100);
  expect(footGap()).toBeCloseTo(gap, 0);
  expect(topOf(fund("C"))).toBeLessThan(place - 50);
  expect(strength(fund("A"))).toBeLessThan(0.1);
  await rest();
  expect(topOf(fund("C"))).toBeCloseTo(first, 0);
  expect(footGap()).toBeCloseTo(gap, 0);
});

it("brings funds back from nothing, with the last row on the card's edge", async () => {
  await start();
  const gap = footGap();
  await search("Fund C");
  await rest();
  await seen();
  const height = card().offsetHeight;
  await search("");
  hold(0);
  expect(strength(fund("A"))).toBe(0);
  expect(strength(fund("C"))).toBe(1);
  expect(card().offsetHeight).toBe(height);
  expect(footGap()).toBeCloseTo(gap, 0);
});

it("turns round from what is drawn when the search is cleared midway", async () => {
  await start();
  const place = topOf(fund("A"));
  await search("Fund C");
  hold(80);
  const [drawn, height, along] = [strength(fund("A")), card().offsetHeight, topOf(fund("C"))];
  expect(drawn).toBeLessThan(0.7);
  await search("");
  hold(0);
  expect(strength(fund("A"))).toBeCloseTo(drawn, 1);
  expect(topOf(fund("A"))).toBeCloseTo(place, 0);
  expect(Math.abs(card().offsetHeight - height)).toBeLessThan(3);
  expect(Math.abs(topOf(fund("C")) - along)).toBeLessThan(3);
  await rest();
  // Back in the layout, with nothing left of the place it had been given.
  expect(fund("A").style.position).toBe("");
  expect(fund("A").style.width).toBe("");
});

it("lets the last row leave and come back on the card's edge when nothing is found", async () => {
  await start();
  const gap = footGap();
  await search("nothing");
  hold(0);
  expect(strength(foot())).toBe(1);
  expect(footGap()).toBeCloseTo(gap, 0);
  expect(strength(find(".search-empty"))).toBe(0);
  await rest();
  expect(foot().inert).toBe(true);
  expect(getComputedStyle(foot()).visibility).toBe("hidden");
  await seen();
  await search("");
  hold(0);
  expect(strength(foot())).toBe(0);
  expect(footGap()).toBeCloseTo(gap, 0);
  expect(strength(find(".search-empty"))).toBe(1);
  await rest();
  expect(host.querySelector(".search-empty")).toBeNull();
  expect(footGap()).toBeCloseTo(gap, 0);
});

it("eases the sort button to its new word, which is the page's word at once", async () => {
  await start();
  const face = find(".holdings-sort-face");
  const width = face.getBoundingClientRect().width;
  const select = find("#holdings-sort") as HTMLSelectElement;
  select.value = "netInvested:desc";
  select.dispatchEvent(new Event("change", { bubbles: true }));
  await Promise.resolve();
  hold(0);
  expect(face.textContent).toBe("Sort Net invested");
  expect(face.getBoundingClientRect().width).toBeCloseTo(width, 0);
  expect(strength(find(".holdings-sort-field:not(.step-copy)"))).toBe(0);
  expect(strength(find(".holdings-sort-field.step-copy"))).toBe(1);
  await rest();
  expect(face.getBoundingClientRect().width).toBeGreaterThan(width + 10);
  await vi.waitFor(() => {
    expect(host.querySelector(".step-copy")).toBeNull();
  });
});
