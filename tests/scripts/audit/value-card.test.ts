import { expect, it } from "vitest";
import { DEMO_REPORT } from "../../../scripts/lib/demo-page.ts";
import { valueCardFault } from "../../../scripts/audit/contrast/value-card.ts";

const measured = { cards: 1, withPicture: 1, judged: 0, measured: 12 };

it("fails when the value card has a gradient and none of its words was measured", () => {
  expect(valueCardFault("overview", measured)).toBeNull();
  expect(valueCardFault("overview", { ...measured, measured: 0 })).toMatch(/none of its words was measured/u);
  expect(valueCardFault("overview", { ...measured, measured: 0, judged: 3 })).toMatch(/none of its words/u);
});

it("lets axe judge a value card without a gradient, but not nobody", () => {
  expect(valueCardFault("overview", { cards: 1, withPicture: 0, judged: 12, measured: 0 })).toBeNull();
  expect(valueCardFault("overview", { cards: 1, withPicture: 0, judged: 0, measured: 0 })).toMatch(/neither axe/u);
});

it("expects the card on Portfolio and on a report, and nowhere else", () => {
  const none = { cards: 0, withPicture: 0, judged: 0, measured: 0 };
  expect(valueCardFault("overview", none)).toMatch(/no value card/u);
  expect(valueCardFault(DEMO_REPORT, none)).toMatch(/A report shows no value card/u);
  expect(valueCardFault("reports", none)).toBeNull();
});
