import { render, type JSX } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import "../../tokens.css";
import "../motion/layers.css";
import { useUnfold } from "../use-unfold";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

function Row(props: { readonly open: boolean }): JSX.Element {
  useUnfold();
  return (
    <details open={props.open}>
      <summary>More</summary>
      <p style={{ blockSize: "120px", margin: 0 }}>First</p>
      <p style={{ blockSize: "80px", margin: 0 }}>Second</p>
    </details>
  );
}

interface Mounted {
  readonly row: HTMLDetailsElement;
  readonly press: () => void;
  readonly height: () => number;
  readonly parts: readonly HTMLElement[];
}

/**
 * Renders with the effects run, so the click listener is attached before the first click. Effects run in a task after the
 * next frame, and Firefox can draw two frames before that task, so waiting for frames let a click toggle natively.
 */
async function mount(open: boolean): Promise<Mounted> {
  await act(() => {
    render(<Row open={open} />, host);
  });
  const row = host.querySelector("details") as HTMLDetailsElement;
  return {
    row,
    press: () => {
      (row.querySelector("summary") as HTMLElement).click();
    },
    height: () => row.getBoundingClientRect().height,
    parts: [...row.querySelectorAll("p")],
  };
}

/** Holds the row's motions still at a part of their way, so a reading does not depend on how fast the frames come. */
function holdAt(row: HTMLElement, part: number): void {
  for (const motion of row.getAnimations({ subtree: true })) {
    motion.pause();
    motion.currentTime = Number(motion.effect?.getComputedTiming().duration) * part;
  }
}
const goOn = (row: HTMLElement): void => {
  for (const motion of row.getAnimations({ subtree: true })) motion.play();
};
const rested = (row: HTMLElement): Promise<void> =>
  vi.waitFor(() => {
    expect(row.getAnimations({ subtree: true })).toHaveLength(0);
  });

it("grows to hold what it opens, and its parts come down into their places one after another", async () => {
  const { row, press, height, parts } = await mount(false);
  const closed = height();
  press();
  expect(row.open).toBe(true);
  holdAt(row, 0.5);
  expect(height()).toBeGreaterThan(closed + 1);
  expect(height()).toBeLessThan(closed + 199);
  const [first, second] = parts.map((part) => Number(getComputedStyle(part).opacity));
  expect(first).toBeGreaterThan(second ?? 1);
  expect(second).toBeGreaterThan(0);
  goOn(row);
  await rested(row);
  expect(height()).toBeCloseTo(closed + 200, 0);
  expect(parts.map((part) => getComputedStyle(part).opacity)).toEqual(["1", "1"]);
});

it("stays open while it goes shut, so what is below it moves with it, and closes when it has", async () => {
  const { row, press, height } = await mount(true);
  const open = height();
  press();
  expect(row.open).toBe(true);
  expect(row.hasAttribute("data-closing")).toBe(true);
  // The first frame still has the whole height: the way back starts where the way there ended.
  expect(height()).toBeGreaterThan(open - 20);
  await rested(row);
  expect(row.open).toBe(false);
  expect(row.hasAttribute("data-closing")).toBe(false);
  expect(height()).toBeCloseTo(open - 200, 0);
});

it("turns round from where it is drawn when it is pressed on the way, in both directions", async () => {
  const { row, press, height } = await mount(false);
  const closed = height();
  press();
  holdAt(row, 0.5);
  const midway = height();
  goOn(row);
  press();
  expect(row.hasAttribute("data-closing")).toBe(true);
  expect(Math.abs(height() - midway)).toBeLessThan(20);
  press();
  expect(row.hasAttribute("data-closing")).toBe(false);
  expect(Math.abs(height() - midway)).toBeLessThan(20);
  press();
  await rested(row);
  expect(row.open).toBe(false);
  expect(height()).toBeCloseTo(closed, 0);
});

it("opens at once when nobody pressed it, with everything in its place", async () => {
  const { row, height, parts } = await mount(false);
  const closed = height();
  row.open = true;
  expect(height()).toBeCloseTo(closed + 200, 0);
  expect(row.getAnimations({ subtree: true })).toHaveLength(0);
  expect(getComputedStyle(parts[0] as HTMLElement).opacity).toBe("1");
});
