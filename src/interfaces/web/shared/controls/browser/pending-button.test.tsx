// The app loads preact/compat, so the button is tested with it.
import "preact/compat";
import { createRef, render } from "preact";
import { useState } from "preact/hooks";
import { afterEach, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import "../../tokens.css";
// Its own background is what makes WebKit draw a button's shadow, so the app's button styles are loaded too.
import "../../../app/styles/forms-and-buttons.css";
import "../../ui/control-feedback.css";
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

function show(busy: boolean, more: { disabled?: boolean; label?: string; busyLabel?: string } = {}): void {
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
      expect(button().getAnimations({ subtree: true })).toHaveLength(0);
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
  // What cannot be pressed has no depth, only a faint edge; what is busy has an edge in the color of its words.
  expect(unavailable.edge).toMatch(/^rgba\(59, 71, 99, [\d.]+\) 0px 0px 0px 1px inset$/);
  expect(busy.edge).toMatch(/^rgb\(20, 25, 36\) 0px 0px 0px 1px inset$/);
});

it("turns the main button gray when it cannot be pressed, and keeps it blue while it is busy", async () => {
  const paint = async (busy: boolean, disabled: boolean): Promise<string> => {
    render(<PendingButton level="primary" busy={busy} disabled={disabled} label="Save" busyLabel="Saving…" />, host);
    await vi.waitFor(() => {
      expect(button().getAnimations({ subtree: true })).toHaveLength(0);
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
