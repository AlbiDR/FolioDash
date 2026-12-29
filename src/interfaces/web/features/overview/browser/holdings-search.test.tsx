// The app loads preact/compat, so the page is tested with it.
import "preact/compat";
import { render, type JSX } from "preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { date, euros } from "../../../../../../tests/fixtures/ledger-builders";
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
    totalInvested: euros(1000),
    gain: euros(100),
    closedGain: euros(0),
    openGain: euros(100),
    gainPercent: 0.1,
    monthlyGain: null,
    monthlyGainPercent: null,
    share: 0.125,
  },
}));

function Card(props: { readonly listed?: readonly OverviewFund[] }): JSX.Element {
  const listed = props.listed ?? funds;
  return <HoldingsCard funds={listed} dates={[date("2026-11-15")]} held={listed} closed={[]} />;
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
/** Whether a movement is a fund's own on its way to another place. */
const isFund = (entry: Animation): boolean =>
  entry.effect instanceof KeyframeEffect && entry.effect.target?.matches(".holdings-list > li") === true;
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

/** Chooses an order from the sort button. */
async function sortBy(value: string): Promise<void> {
  const select = find("#holdings-sort") as HTMLSelectElement;
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
  await Promise.resolve();
}

it("starts another order from where the funds stand, also after the card was resized without being drawn again", async () => {
  host.style.width = "900px";
  try {
    // Of different worth, so another order moves them.
    const worth = funds.map((entry, index) => ({
      ...entry,
      latest: entry.latest === null ? null : { ...entry.latest, value: euros(1000 + index) },
    }));
    render(<Card listed={worth} />, host);
    await start();
    const columns = (): number =>
      getComputedStyle(find(".holdings-list")).gridTemplateColumns.split(" ").filter(Boolean).length;
    const before = columns();
    expect(before).toBeGreaterThan(1);
    host.style.width = "940px";
    await start();
    expect(columns()).toBe(before);
    const placeOf = (letter: string): readonly number[] => {
      const box = fund(letter).getBoundingClientRect();
      return [box.left, box.top];
    };
    const stood = [placeOf("A"), placeOf("H")];
    await sortBy("value:desc");
    hold(0);
    for (const [index, letter] of ["A", "H"].entries())
      for (const axis of [0, 1]) expect(placeOf(letter)[axis]).toBeCloseTo(stood[index]?.[axis] ?? Number.NaN, 0);
    await rest();
    expect(placeOf("H")).not.toEqual(stood[1]);
  } finally {
    host.style.width = "358px";
  }
});

it("starts other columns from where the funds stood, also after a resize that kept the columns", async () => {
  host.style.width = "900px";
  try {
    await start();
    const list = find(".holdings-list");
    const columns = (): number => getComputedStyle(list).gridTemplateColumns.split(" ").filter(Boolean).length;
    const before = columns();
    const placesOf = (): number[][] =>
      funds.map((entry) => {
        const box = fund(entry.name.slice(-1)).getBoundingClientRect();
        const edge = card().getBoundingClientRect();
        return [box.left - edge.left, box.top - edge.top];
      });
    host.style.width = "940px";
    await start();
    expect(columns()).toBe(before);
    // The resize is over once the card has kept its size for a moment.
    await new Promise((done) => setTimeout(done, 200));
    const stood = placesOf();
    host.style.width = "560px";
    await vi.waitFor(() => {
      expect(host.getAnimations({ subtree: true }).some((entry) => isFund(entry))).toBe(true);
    });
    hold(0);
    expect(columns()).toBeLessThan(before);
    for (const [index, place] of placesOf().entries())
      for (const axis of [0, 1]) expect(place[axis]).toBeCloseTo(stood[index]?.[axis] ?? Number.NaN, 0);
    await rest();
  } finally {
    host.style.width = "358px";
  }
});

it("sets the fund pointed at apart in the share bar, and draws no fund again for it", async () => {
  await start();
  const active = (): number[] =>
    [...find(".holdings-share").children].flatMap((piece, index) => (piece.hasAttribute("data-active") ? [index] : []));
  // Drawing the list again reads where each fund stands, also when nothing in it changes.
  const reads = vi.spyOn(Element.prototype, "getBoundingClientRect");
  const readFunds = (): number =>
    reads.mock.contexts.filter((node) => (node as Element).matches(".holdings-list > li")).length;
  const point = async (type: "pointerenter" | "pointerleave"): Promise<void> => {
    fund("C").dispatchEvent(new PointerEvent(type, { pointerType: "mouse" }));
    await Promise.resolve();
  };
  await point("pointerenter");
  expect(active()).toEqual([2]);
  await point("pointerleave");
  await vi.waitFor(() => {
    expect(active()).toEqual([]);
  });
  await Promise.resolve();
  expect(readFunds()).toBe(0);
  // The same count does see the list drawn again.
  render(<Card />, host);
  expect(readFunds()).toBeGreaterThanOrEqual(funds.length);
  reads.mockRestore();
});

it("leaves no place between two funds that belongs to neither, so the light does not blink on the way", async () => {
  await start();
  fund("A").scrollIntoView({ block: "center", behavior: "instant" });
  const above = fund("A").getBoundingClientRect();
  const below = fund("B").getBoundingClientRect();
  expect(below.top - above.bottom).toBeGreaterThan(4);
  for (let y = above.bottom - 2; y <= below.top + 2; y += 1)
    expect(document.elementFromPoint(above.left + 60, y)?.closest(".holdings-list > li"), String(y)).not.toBeNull();
});

it("keeps the words searched for and the order when the figures change under them", async () => {
  await start();
  await sortBy("value:desc");
  await search("Fund C");
  await rest();
  render(<Card listed={funds.map((entry) => ({ ...entry }))} />, host);
  await rest();
  expect((find("#fund-search") as HTMLInputElement).value).toBe("Fund C");
  expect((find("#holdings-sort") as HTMLSelectElement).value).toBe("value:desc");
  expect(host.querySelectorAll(".holdings-list > li")).toHaveLength(1);
});
