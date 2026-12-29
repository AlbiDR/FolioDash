import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { expenseReport, parseExpenseDay } from "../../../../../core/expenses/work-expenses";
import { parseIsoDate } from "../../../../../core/values/iso-date";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { ExpenseCategories } from "../expense-categories";
import "../../../shared/tokens.css";
import "../../../app/styles/controls-and-charts.css";
import "../../../presentation/charts/bars.css";
import "../styles/base.css";
import "../styles/categories-and-record.css";
import "../styles/responsive-and-hover.css";

const host = document.createElement("div");
host.style.width = "360px";
document.body.append(host);
afterEach(() => {
  render(null, host);
});

/** One synthetic day: nothing was spent on the way home, so that category has no piece. */
const day = parseExpenseDay({ date: "2026-03-02", amounts: [200, 600, 0, 200, null], revision: "r1" });
const today = parseIsoDate("2026-03-10");
if (day === null || today === null) throw new Error("The synthetic day is not valid");
const report = expenseReport([day], 2026, today);

function draw(hidden: boolean): void {
  void act(() => {
    render(
      <PrivacyProvider hidden={hidden}>
        <ExpenseCategories report={report} ready hidden={hidden} />
      </PrivacyProvider>,
      host,
    );
  });
}
function pointAt(row: number): void {
  void act(() => {
    host
      .querySelectorAll(".expense-category-legend li")
      .item(row)
      .dispatchEvent(new PointerEvent("pointerenter", { bubbles: false, pointerType: "mouse" }));
  });
}
const bar = () => host.querySelector<HTMLElement>(".share-bar");
/** The pieces a person can see. A category without costs keeps an empty one, which must take no room at all. */
const pieces = () => [...(bar()?.children ?? [])].filter((piece) => piece.getBoundingClientRect().width > 0);
const standing = () => pieces().map((piece) => piece.hasAttribute("data-active"));

it("makes the piece of the category pointed at stand out, and lets go when the pointer leaves", async () => {
  draw(false);
  expect(standing()).toStrictEqual([false, false, false]);
  pointAt(1);
  expect(bar()?.hasAttribute("data-pointing")).toBe(true);
  expect(standing()).toStrictEqual([false, true, false]);
  void act(() => {
    host.querySelector(".expense-category-legend li:nth-child(2)")?.dispatchEvent(new PointerEvent("pointerleave"));
  });
  await vi.waitFor(() => {
    expect(bar()?.hasAttribute("data-pointing")).toBe(false);
  });
});

it("fills the bar from edge to edge with the pieces that have a share, one gap apart", () => {
  draw(false);
  const box = bar()?.getBoundingClientRect();
  const drawn = pieces().map((piece) => piece.getBoundingClientRect());
  expect(drawn[0]?.left).toBeCloseTo(box?.left ?? Number.NaN, 1);
  expect(drawn.at(-1)?.right).toBeCloseTo(box?.right ?? Number.NaN, 1);
  for (const [index, piece] of drawn.slice(1).entries())
    expect(piece.left - (drawn[index]?.right ?? 0)).toBeCloseTo(2, 1);
});

it("dims nothing for a category without a piece, or while amounts are hidden", () => {
  draw(false);
  pointAt(2);
  expect(bar()?.hasAttribute("data-pointing")).toBe(false);
  draw(true);
  pointAt(1);
  expect(bar()?.children.length).toBe(1);
  expect(bar()?.hasAttribute("data-pointing")).toBe(false);
});

it("keeps the height of every row when amounts are hidden, and says no share", async () => {
  const heights = () => [...host.querySelectorAll(".expense-category-legend li")].map((row) => row.clientHeight);
  // The rows of a phone, and the columns of a wide card.
  host.style.containerName = "expense-averages";
  host.style.containerType = "inline-size";
  // As on the page: a line has the app's own height, and the font is there, so dots stand no taller than digits.
  host.style.lineHeight = "var(--leading-body)";
  host.style.fontFamily = "var(--font-body)";
  await Promise.all(["400 1rem Inter", "600 1rem Inter"].map((font) => document.fonts.load(font)));
  try {
    for (const width of ["360px", "760px"]) {
      host.style.width = width;
      draw(false);
      expect(host.textContent).toContain("%");
      const shown = heights();
      draw(true);
      expect(host.textContent).not.toContain("%");
      expect(heights()).toStrictEqual(shown);
    }
  } finally {
    host.removeAttribute("style");
    host.style.width = "360px";
  }
});
