/*
 * Presses while the new theme spreads, made by the browser's own pointer and keyboard. They must arrive as real presses on
 * the control they were made on, so a press taken back, a control that is off and what only a person's own press may do
 * behave as they do at any other moment (app/toolbar/theme-presses.ts).
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../shared/tokens.css";
import "../../shared/ui/motion/arrival.css";
import { offerTurn, revealFrom } from "../toolbar/theme-morph";

const root = document.documentElement;
const host = document.createElement("div");
host.style.cssText = "display:flex;flex-wrap:wrap;gap:24px;padding:24px";
document.body.append(host);

const owner = { turn: vi.fn<(back: boolean) => void>(), paint: vi.fn<() => void>() };
/** What a press on the theme button does when no reveal runs: it starts one, as theme-switch.tsx does. */
const change = vi.fn<() => void>();
let theme: HTMLButtonElement;

function control(words: string, set: (button: HTMLButtonElement) => void = () => undefined) {
  const button = document.createElement("button");
  const inside = document.createElement("span");
  const pressed = vi.fn<(real: boolean, allowed: boolean) => void>();
  inside.style.cssText = "display:block;padding:16px";
  inside.textContent = words;
  button.append(inside);
  button.addEventListener("click", (event) => {
    pressed(event.isTrusted, navigator.userActivation.isActive);
  });
  set(button);
  host.append(button);
  return { button, pressed };
}
const drawn = (): boolean => root.matches(":active-view-transition");
/** The old theme's picture is up and its hole is growing. */
const circle = (): Animation | undefined =>
  document
    .getAnimations()
    .find(({ effect }) => effect instanceof KeyframeEffect && effect.getKeyframes()[0]?.["clipPath"] !== undefined);
const gone = (): Promise<void> =>
  vi.waitFor(() => {
    expect(drawn()).toBe(false);
    expect(root.hasAttribute("data-theme-reveal")).toBe(false);
  });
async function spread(): Promise<void> {
  revealFrom(theme, () => {
    change();
    offerTurn(owner);
  });
  await vi.waitFor(() => {
    expect(Number(circle()?.currentTime ?? 0)).toBeGreaterThan(50);
  });
}

beforeEach(() => {
  // Long enough that a press on a busy machine is still made while the picture is up.
  root.style.setProperty("--time-reveal", "20s");
  theme = control("Theme").button;
  theme.addEventListener("click", () => {
    revealFrom(theme, change);
  });
});
afterEach(async () => {
  document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  await gone();
  host.replaceChildren();
  root.style.removeProperty("--time-reveal");
  vi.clearAllMocks();
});

it("lets a press through to the control it was made on, as the person's own press, and gives way at once", async () => {
  const eye = control("Amounts shown");
  await spread();
  await userEvent.click(eye.button);
  expect(eye.pressed).toHaveBeenCalledExactlyOnceWith(true, true);
  await gone();
  expect(owner.turn).not.toHaveBeenCalled();
});

it("lets a press be taken back by sliding off, whatever lies under the release", async () => {
  const keep = control("Keep it");
  const yes = control("Yes, delete it");
  await spread();
  await userEvent.dragAndDrop(keep.button, yes.button);
  await gone();
  expect(keep.pressed).not.toHaveBeenCalled();
  expect(yes.pressed).not.toHaveBeenCalled();
});

it.each<[string, (button: HTMLButtonElement) => void]>([
  ["disabled", (button) => (button.disabled = true)],
  ["inert", (button) => (button.inert = true)],
])("never reaches a control that is %s", async (_name, set) => {
  const off = control("Yes, delete it", set);
  await spread();
  await userEvent.click(off.button, { force: true });
  await gone();
  expect(off.pressed).not.toHaveBeenCalled();
});

it("counts a double press as two, and never more", async () => {
  const add = control("Add");
  await spread();
  await userEvent.dblClick(add.button);
  await gone();
  expect(add.pressed.mock.calls).toEqual([
    [true, true],
    [true, true],
  ]);
});

it("lets the keyboard press the control in focus, once", async () => {
  const keep = control("Keep it");
  await spread();
  keep.button.focus();
  await userEvent.keyboard("{Enter}");
  await gone();
  expect(keep.pressed).toHaveBeenCalledOnce();
  expect(keep.pressed.mock.calls[0]?.[0]).toBe(true);
});

it("turns round on every press of the button that started it, and starts no second change", async () => {
  await spread();
  // From the middle, so the way back is as long as the way there: turned near its start, the hole is closed again, and the
  // reveal over, before a busy machine makes the next press.
  const hole = circle();
  if (hole !== undefined) hole.currentTime = 10_000;
  await userEvent.click(theme);
  expect(owner.turn.mock.calls).toEqual([[true]]);
  // WebKit and Firefox say the new direction once the turned animation is ready.
  await vi.waitFor(() => {
    expect(circle()?.playbackRate).toBe(-1);
  });
  await userEvent.click(theme);
  theme.focus();
  await userEvent.keyboard("{Enter}");
  expect(owner.turn.mock.calls).toEqual([[true], [false], [true]]);
  expect(change).toHaveBeenCalledOnce();
  expect(drawn()).toBe(true);
});

it("shows the new theme as the page itself, and only the old one as a picture", async () => {
  await spread();
  const { left, top, width, height } = theme.getBoundingClientRect();
  expect(theme.contains(document.elementFromPoint(left + width / 2, top + height / 2))).toBe(true);
  expect(getComputedStyle(root).viewTransitionName).toBe("none");
  expect((circle()?.effect as KeyframeEffect | null)?.pseudoElement).toBe("::view-transition-old(root)");
});
