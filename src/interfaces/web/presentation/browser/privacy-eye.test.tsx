import { type JSX, render } from "preact";
import { useState } from "preact/hooks";
import { afterEach, expect, it } from "vitest";
import { settle } from "../../../../../tests/fixtures/saves/screen";
import "../../shared/tokens.css";
import "../../shared/ui/motion/state-navigation.css";
import "../../shared/ui/motion/state-icons.css";
import { PrivacyToggle } from "../privacy/privacy";

const host = document.createElement("div");
// The browser's own pointer can rest where the button appears, and would start a glance no test asked for.
host.style.pointerEvents = "none";
document.body.append(host);
afterEach(() => {
  render(null, host);
});

function Toggle(): JSX.Element {
  const [hidden, setHidden] = useState(false);
  return <PrivacyToggle hidden={hidden} onChange={setHidden} />;
}

const find = (selector: string): Element => {
  const found = host.querySelector(selector);
  if (found === null) throw new Error(`No ${selector}`);
  return found;
};
const pose = (name = "--eye-shut"): number => Number(getComputedStyle(find(".privacy-icon")).getPropertyValue(name));
const press = async (): Promise<void> => {
  find("button").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await Promise.resolve();
};
async function until(done: () => boolean): Promise<void> {
  while (!done()) await new Promise(requestAnimationFrame);
}

it("keeps one eye for both states, whole in every frame, and poses it from the button's state", async () => {
  render(<Toggle />, host);
  await settle();
  const lids = find('[data-part="lids"]');
  const drawn = lids.getAttribute("d");
  expect(pose()).toBe(0);
  await press();
  await until(() => pose() > 0.2);
  // The same lids, still the whole outline: a gap is only ever cut by its band.
  expect(find('[data-part="lids"]')).toBe(lids);
  expect(lids.getAttribute("d")).toBe(drawn);
  await until(() => pose() === 1);
  expect(find("button").getAttribute("aria-pressed")).toBe("true");
});

it("turns round from where the eye is drawn when it is pressed midway", async () => {
  render(<Toggle />, host);
  await settle();
  await press();
  await until(() => pose() > 0.3);
  const reached = pose();
  await press();
  const after = pose();
  expect(Math.abs(after - reached)).toBeLessThan(0.35);
  expect(after).toBeGreaterThan(0);
  await until(() => pose() === 0);
});

it("blinks under a pointer, and goes on from inside the blink when the pointer leaves or presses", async () => {
  render(<Toggle />, host);
  await settle();
  const pointer = (kind: string, pointerType = "mouse"): void => {
    find("button").dispatchEvent(new PointerEvent(kind, { pointerType }));
  };
  pointer("pointerenter", "touch");
  await settle();
  expect(pose("--eye-lid")).toBe(1);

  for (const leave of [true, false]) {
    // A slow machine can draw no frame inside the short blink: then the pointer comes again.
    await until(() => {
      const blinking = find("button").getAnimations({ subtree: true }).length > 0;
      if (!blinking) pointer("pointerleave");
      if (!blinking) pointer("pointerenter");
      return pose("--eye-lid") < 0.6;
    });
    if (leave) pointer("pointerleave");
    else await press();
    // From rest it would start again at 1.
    expect(pose("--eye-lid")).toBeLessThan(0.95);
    await until(() => pose("--eye-lid") === 1);
  }
  await until(() => pose() === 1);
  // The pointer that pressed is still there, and starts nothing.
  await settle();
  expect(pose()).toBe(1);
});
