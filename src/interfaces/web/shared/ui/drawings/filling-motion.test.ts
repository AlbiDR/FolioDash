import { describe, expect, it } from "vitest";
import { watchLean } from "./filling-motion";

class FakeLink extends EventTarget {
  keyboard = false;
  matches(): boolean {
    return this.keyboard;
  }
  getBoundingClientRect(): DOMRect {
    return { left: 10, right: 110, top: 20, bottom: 60 } as DOMRect;
  }
}

function watch() {
  const link = new FakeLink();
  const page = new EventTarget();
  let leans = false;
  const stop = watchLean(link, page, (next) => {
    leans = next;
  });
  const send = (to: EventTarget, type: string, clientX = 50, clientY = 40, pointerType = "mouse"): boolean => {
    to.dispatchEvent(Object.assign(new Event(type), { clientX, clientY, pointerType }));
    return leans;
  };
  return { link, page, send, stop };
}

describe("the lean of a filling icon", () => {
  it("comes with a mouse and goes once it is outside", () => {
    const { link, send } = watch();
    expect(send(link, "pointerenter")).toBe(true);
    expect(send(link, "pointerleave", 200)).toBe(false);
  });

  it("stays while something covers the link under a pointer that has not moved away", () => {
    const { link, page, send } = watch();
    send(link, "pointerenter");
    expect(send(link, "pointerleave")).toBe(true);
    expect(send(page, "pointermove", 60)).toBe(true);
    expect(send(page, "pointermove", 60, 60)).toBe(false);
    expect(send(page, "pointermove")).toBe(false);
  });

  it("never comes from a touch", () => {
    const { link, send } = watch();
    expect(send(link, "pointerenter", 50, 40, "touch")).toBe(false);
    expect(send(link, "pointerleave", 50, 40, "touch")).toBe(false);
  });

  it("comes with the keyboard's focus, and not with the focus of a press", () => {
    const { link, send } = watch();
    expect(send(link, "focus")).toBe(false);
    link.keyboard = true;
    expect(send(link, "focus")).toBe(true);
    expect(send(link, "blur")).toBe(false);
  });

  it("hears nothing more once it is stopped", () => {
    const { link, send, stop } = watch();
    stop();
    expect(send(link, "pointerenter")).toBe(false);
  });
});
