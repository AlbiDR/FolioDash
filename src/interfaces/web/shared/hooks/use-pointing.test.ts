import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createPointing } from "./use-pointing";

/** Stands in for the browser's element: focused from the keyboard, or by a press. */
class Focused {
  constructor(private readonly fromKeyboard: boolean) {}
  matches(): boolean {
    return this.fromKeyboard;
  }
}
const pointer = (pointerType: string): PointerEvent => ({ pointerType }) as PointerEvent;
const focus = (fromKeyboard: boolean): FocusEvent => ({ target: new Focused(fromKeyboard) }) as unknown as FocusEvent;

beforeEach(() => {
  vi.stubGlobal("Element", Focused);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it("tells the one used last, and the other again when it lets go, the first item included", () => {
  const told = vi.fn();
  const pointing = createPointing<number>(told);
  pointing(0).onFocusIn(focus(true));
  pointing(1).onPointerEnter(pointer("mouse"));
  pointing(1).onPointerLeave();
  pointing(1).onPointerEnter(pointer("mouse"));
  pointing(2).onFocusIn(focus(true));
  pointing(2).onFocusOut();
  pointing(1).onPointerLeave();
  expect(told.mock.calls.flat()).toEqual([0, 1, 0, 1, 2, 1, null]);
});

it("says nothing for a finger, a press that focuses, or an item left after another was reached", () => {
  const told = vi.fn();
  const pointing = createPointing<number>(told);
  pointing(0).onPointerEnter(pointer("touch"));
  pointing(0).onPointerLeave();
  pointing(0).onFocusIn(focus(false));
  pointing(0).onFocusOut();
  expect(told).not.toHaveBeenCalled();
  pointing(0).onPointerEnter(pointer("mouse"));
  pointing(1).onPointerEnter(pointer("mouse"));
  pointing(0).onPointerLeave();
  expect(told.mock.calls.flat()).toEqual([0, 1]);
});
