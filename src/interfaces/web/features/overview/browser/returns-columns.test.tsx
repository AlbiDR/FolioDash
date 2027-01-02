// The app loads preact/compat, so the card is tested with it.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { MONTH_NAMES } from "../../../../../core/values/iso-date";
import type { ReturnsCell, ReturnsYear } from "../model/returns-grid";
import { ReturnsCard } from "../returns-card";
import "../../../shared/tokens.css";
import "../../../app/styles/typography-and-structure.css";
import "../../../app/styles/shell.css";
import "../styles/returns.css";

// The two halves of a year stand side by side in a wide card and under each other in a narrow one.
const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const half = (from: number): ReturnsCell[] =>
  [0, 1, 2, 3, 4, 5].map((at) => ({
    month: from + at,
    name: `M${String(from + at)}`,
    percent: 0.01,
    band: 2,
    pending: false,
    report: null,
  }));
const years: readonly ReturnsYear[] = [{ year: 2025, heading: "2025", total: 0.1, halves: [half(1), half(7)] }];

const halves = (): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(".returns-half")];
const block = (): Element => {
  const found = host.querySelector(".returns-years");
  if (found === null) throw new Error("No years");
  return found;
};
const places = (): number[][] =>
  halves().map((row) => {
    const [box, edge] = [row.getBoundingClientRect(), block().getBoundingClientRect()];
    return [box.left - edge.left, box.top - edge.top];
  });
const wait = (time: number): Promise<unknown> => new Promise((done) => setTimeout(done, time));

it("starts the halves from where they stood when the columns change after a resize that kept them", async () => {
  host.style.width = "1000px";
  render(<ReturnsCard years={years} />, host);
  // The resize is over once the card has kept its size for a moment.
  await wait(200);
  host.style.width = "1200px";
  await wait(200);
  for (const animation of host.getAnimations({ subtree: true })) animation.finish();
  const stood = places();
  expect(stood[1]?.[0]).toBeGreaterThan(500);
  host.style.width = "600px";
  await vi.waitFor(() => {
    const moving = halves().flatMap((row) => row.getAnimations());
    expect(moving.length).toBeGreaterThan(0);
    for (const animation of moving) {
      animation.pause();
      animation.currentTime = 0;
    }
  });
  expect(places()[1]?.[0]).toBeCloseTo(stood[1]?.[0] ?? Number.NaN, 0);
  expect(places()[1]?.[1]).toBeCloseTo(stood[1]?.[1] ?? Number.NaN, 0);
});

it("names the month in progress like every other, and tells a screen reader that it is in progress", () => {
  const cells = half(7).map((cell, at) => ({ ...cell, name: MONTH_NAMES[6 + at] ?? "", pending: at === 5 }));
  host.style.width = "1000px";
  render(<ReturnsCard years={[{ year: 2026, heading: "Year to date", total: 0.1, halves: [cells] }]} />, host);
  const names = [...host.querySelectorAll<HTMLElement>(".returns-cell-name")];
  const drawn = names.map(
    (name) => name.querySelector(".length-stages-words:not([data-words])")?.firstChild?.textContent,
  );
  expect(drawn).toEqual(MONTH_NAMES.slice(6));
  expect(host.textContent).not.toContain("so far");
  expect(names[5]?.querySelector(".visually-hidden")?.textContent).toBe(", month in progress");
  expect(host.querySelectorAll(".returns-cell[data-pending]")).toHaveLength(1);
});

it.each([256, 326, 700, 1000])(
  "keeps the row of the month in progress as tall as any other in a card of %ipx",
  (width) => {
    const named = (from: number, pending: number): ReturnsCell[] =>
      half(from).map((cell, at) => ({ ...cell, name: MONTH_NAMES[from - 1 + at] ?? "", pending: at === pending }));
    host.style.width = `${String(width)}px`;
    render(
      <ReturnsCard years={[{ year: 2026, heading: "2026", total: 0.1, halves: [named(1, -1), named(7, 5)] }]} />,
      host,
    );
    const [plain, running] = halves().map((row) => row.getBoundingClientRect().height);
    expect(running).toBe(plain);
  },
);
