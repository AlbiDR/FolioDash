import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { HoldingsList } from "../holdings-list";
import type { OverviewFund } from "../model/overview-model";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

const NONE: ReadonlySet<string> = new Set();
const fund = (isin: string): OverviewFund => ({
  isin,
  name: isin,
  fullName: isin,
  status: "active",
  values: [],
  netInvested: [],
  latest: null,
});
const show = (isins: readonly string[], leaving = NONE, fresh = NONE): void => {
  render(
    <HoldingsList
      funds={isins.map(fund)}
      colors={new Map()}
      fresh={fresh}
      leaving={leaving}
      onPoint={() => undefined}
    />,
    host,
  );
};
const rising = () =>
  [...host.querySelectorAll(".holdings-list > li")].map((box) => box.classList.contains("motion-fund-rise"));

it("lets only the funds the card opened with rise in turn, never one a search took away and brought back", () => {
  show(["A", "B"]);
  expect(rising()).toEqual([true, true]);
  show(["A", "B"], new Set(["B"]));
  expect(rising()).toEqual([true, false]);
  show(["A"]);
  show(["A", "B"], NONE, new Set(["B"]));
  expect(rising()).toEqual([true, false]);
  show(["B", "A"]);
  expect(rising()).toEqual([false, true]);
});

it("keeps each fund's turn when the order changes, so no box goes back to wait", () => {
  const turn = (box: number) =>
    host.querySelectorAll<HTMLElement>(".holdings-list > li")[box]?.style.getPropertyValue("--motion-index");
  show(["A", "B"]);
  show(["B", "A"]);
  expect([turn(0), turn(1)]).toEqual(["1", "0"]);
});

it("does not let a box that has risen rise again when the order changes", () => {
  show(["A", "B"]);
  host.querySelector(".holdings-list > li")?.dispatchEvent(new AnimationEvent("animationend", { bubbles: true }));
  show(["B", "A"]);
  expect(rising()).toEqual([true, false]);
});
