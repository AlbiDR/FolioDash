// The app loads preact/compat, so the button is tested with it.
import "preact/compat";
import { createRef, render } from "preact";
import { useState } from "preact/hooks";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import "../../tokens.css";
// Its own background is what makes WebKit draw a button's shadow, so the app's button styles are loaded too.
import "../../../app/styles/forms-and-buttons.css";
import "../../ui/control-feedback.css";
import "../../ui/motion/layers.css";
import "../../ui/motion/work.css";
import { PendingButton } from "../pending-button";

const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
afterEach(() => {
  vi.restoreAllMocks();
  render(null, host);
  host.replaceChildren();
});

const button = (): HTMLButtonElement => host.querySelector("button") as HTMLButtonElement;

function show(
  busy: boolean,
  more: { disabled?: boolean; saved?: boolean; label?: string; busyLabel?: string } = {},
): void {
  render(<PendingButton busy={busy} label="Save" busyLabel="Saving the statement…" {...more} />, host);
}

it("shows its label at rest and its busy label while busy, and states both", async () => {
  show(false);
  expect(button().textContent).toBe("Save");
  expect(button().disabled).toBe(false);
  expect(button().getAttribute("aria-busy")).toBe("false");
  await expect.element(page.getByRole("button", { name: "Save", exact: true })).toBeVisible();
  show(true);
  expect(button().textContent).toBe("Saving the statement…");
  expect(button().disabled).toBe(true);
  expect(button().getAttribute("aria-busy")).toBe("true");
  await expect.element(page.getByRole("button", { name: "Saving the statement…", exact: true })).toBeVisible();
});

it("runs its action once, however often it is pressed while busy", async () => {
  const action = vi.fn();
  function Saver() {
    const [busy, setBusy] = useState(false);
    return (
      <PendingButton
        busy={busy}
        label="Save"
        busyLabel="Saving…"
        onClick={() => {
          action();
          setBusy(true);
        }}
      />
    );
  }
  render(<Saver />, host);
  await userEvent.click(button());
  await vi.waitFor(() => {
    expect(button().disabled).toBe(true);
  });
  await userEvent.keyboard("{Enter} ");
  button().click();
  await userEvent.click(button(), { force: true });
  expect(action).toHaveBeenCalledTimes(1);
});

describe("the focus while an action runs", () => {
  // The browser drops the focus of a button that is disabled when it next draws the page.
  const drawn = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 20)));

  it("comes back to the button at the end, for a person at the keyboard with its ring", async () => {
    show(false);
    await userEvent.keyboard("{Tab}");
    button().focus();
    show(true);
    await drawn();
    show(false);
    expect(document.activeElement).toBe(button());
    expect(button().matches(":focus-visible")).toBe(true);
  });

  it("stays where the person went meanwhile, and never comes to a button that did not have it", async () => {
    const field = document.createElement("input");
    document.body.append(field);
    show(false);
    button().focus();
    show(true);
    field.focus();
    show(false);
    expect(document.activeElement).toBe(field);
    field.remove();
    show(true);
    await drawn();
    show(false);
    expect(document.activeElement).toBe(document.body);
  });

  it("does not come back to a button that still cannot be pressed", async () => {
    show(false);
    button().focus();
    show(true);
    await drawn();
    show(false, { disabled: true });
    expect(document.activeElement).not.toBe(button());
  });
});

it("is the same width at rest and busy, whichever label is longer", () => {
  for (const [label, busyLabel] of [
    ["Save", "Saving the statement…"],
    ["Keep these answers and continue", "Saving…"],
  ] as const) {
    show(false, { label, busyLabel });
    const rest = button().getBoundingClientRect();
    show(true, { label, busyLabel });
    const busy = button().getBoundingClientRect();
    expect([busy.width, busy.height]).toEqual([rest.width, rest.height]);
  }
});

it("looks busy, not merely unavailable, and unavailable when it only cannot be pressed", async () => {
  const settled = async (): Promise<{ opacity: number; edge: string }> => {
    await vi.waitFor(() => {
      expect(button().getAnimations()).toHaveLength(0);
    });
    const style = getComputedStyle(button());
    return { opacity: Number(style.opacity), edge: style.boxShadow };
  };
  show(false, { disabled: true });
  expect(button().disabled).toBe(true);
  expect(button().getAttribute("aria-busy")).toBe("false");
  const unavailable = await settled();
  show(true);
  const busy = await settled();
  expect(busy.opacity).toBeGreaterThan(unavailable.opacity);
  // What cannot be pressed has no depth, only a faint edge; what is busy keeps its strength and stays pressed down.
  expect(unavailable.edge).toMatch(/^rgba\(59, 71, 99, [\d.]+\) 0px 0px 0px 1px inset$/);
  expect(busy.opacity).toBe(1);
  expect(busy.edge).toMatch(/rgba\(59, 71, 99, 0\.13\) 0px 0px 0px 999px inset/);
});

describe("the ring and the tick", () => {
  const mark = (): string | null | undefined =>
    button().querySelector(".pending-label > span:first-child .work-mark")?.getAttribute("data-done");
  const tick = (): Element | null => button().querySelector("[data-icon='check']");

  it("turns five times while the action runs, then stands still beside the words", () => {
    show(false);
    expect(mark()).toBeUndefined();
    show(true);
    expect(mark()).toBe("false");
    expect(tick()).toBeNull();
    const [turning] = (button().querySelector(".work-ring") as Element).getAnimations();
    const timing = turning?.effect?.getComputedTiming();
    expect([timing?.duration, timing?.iterations]).toEqual([900, 5]);
    turning?.finish();
    expect(button().textContent).toBe("Saving the statement…");
  });

  it("never draws a tick for an end nobody calls saved", () => {
    for (const more of [{}, { saved: false }]) {
      show(true, more);
      show(false, more);
      expect(mark()).toBeUndefined();
      expect(tick()).toBeNull();
    }
  });

  it("shows the ring and not a tick while it is busy again, whatever was saved before", () => {
    show(true, { saved: true });
    expect(mark()).toBe("false");
    expect(tick()).toBeNull();
  });

  it("closes the turning ring into a tick in 460 ms, and keeps its size through all three", () => {
    show(false, { saved: false });
    const rest = button().getBoundingClientRect();
    show(true, { saved: false });
    const ring = button().querySelector(".work-ring") as Element;
    const [turning] = ring.getAnimations();
    show(false, { saved: true });
    expect(button().querySelector(".work-ring")).toBe(ring);
    // The same turn goes on, so the ring closes from where it is and never jumps back to the top.
    expect(ring.getAnimations()).toContain(turning);
    const closing = (button().querySelector(".work-arc") as Element).getAnimations();
    expect(closing.map((animation) => animation.effect?.getComputedTiming().endTime)).toEqual([460]);
    expect(tick()).not.toBeNull();
    expect(button().textContent).toBe("Save");
    const done = button().getBoundingClientRect();
    expect([done.width, done.height]).toEqual([rest.width, rest.height]);
    for (const animation of button().getAnimations({ subtree: true })) animation.finish();
    expect(getComputedStyle(ring).visibility).toBe("hidden");
  });
});

it("turns the main button gray when it cannot be pressed, and keeps it blue while it is busy", async () => {
  const paint = async (busy: boolean, disabled: boolean): Promise<string> => {
    render(<PendingButton level="primary" busy={busy} disabled={disabled} label="Save" busyLabel="Saving…" />, host);
    await vi.waitFor(() => {
      expect(button().getAnimations()).toHaveLength(0);
    });
    const style = getComputedStyle(button());
    expect(style.opacity).toBe("1");
    return style.backgroundImage;
  };
  expect(await paint(false, true)).toBe("none");
  const rest = await paint(false, false);
  expect(rest).toContain("linear-gradient");
  expect(await paint(true, false)).toBe(rest);
});

it("cues the change of words once, and not at all under reduced motion", async () => {
  const cue = (): Animation[] => (button().querySelector(".pending-label > span") as HTMLElement).getAnimations();
  show(false);
  expect(cue()).toHaveLength(0);
  show(true);
  await vi.waitFor(() => {
    expect(cue()).toHaveLength(1);
  });
  await cue()[0]?.finished;
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  Object.defineProperty(media, "matches", { value: true });
  vi.spyOn(window, "matchMedia").mockReturnValue(media);
  show(false);
  expect(button().textContent).toBe("Save");
  await new Promise((resolve) => setTimeout(resolve, 150));
  expect(cue()).toHaveLength(0);
});

it("keeps what the screen gives it: type, class, icon, attributes and a ref", () => {
  const ref = createRef<HTMLButtonElement>();
  render(
    <PendingButton
      ref={ref}
      type="submit"
      class="import-next"
      aria-hidden
      tabIndex={-1}
      icon={<svg />}
      busy={false}
      label="Sync now"
      busyLabel="Syncing…"
    />,
    host,
  );
  expect(ref.current).toBe(button());
  expect([button().type, button().className, button().tabIndex]).toEqual(["submit", "secondary import-next", -1]);
  expect(button().getAttribute("aria-hidden")).toBe("true");
  expect(button().querySelector("svg")).not.toBeNull();
  expect(button().textContent).toBe("Sync now");
});
