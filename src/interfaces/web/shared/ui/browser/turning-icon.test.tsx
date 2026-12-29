import { render, type JSX } from "preact";
import { act } from "preact/test-utils";
import { useState } from "preact/hooks";
import { afterEach, expect, it, vi } from "vitest";
import "../../tokens.css";
import "../control-feedback.css";
import "../motion/state-icons.css";
import "../motion/layers.css";
import "../motion/state-icon-turns.css";
import "../../../app/styles/dialogs.css";
import { DetailDialog } from "../../controls/dialog/detail-dialog";
import { TurningIcon } from "../drawings/turning-icon";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  vi.restoreAllMocks();
  render(null, host);
  host.replaceChildren();
});

const show = (icon: JSX.Element): Promise<void> =>
  act(() => {
    render(icon, host);
  });
const face = (name: string): SVGGElement => host.querySelector(`[data-face="${name}"]`) as SVGGElement;
const there = (name: string): number => Number(getComputedStyle(face(name)).getPropertyValue("--face"));
const angle = (): number => Number.parseFloat(getComputedStyle(face("refresh")).rotate) || 0;
const frame = (): Promise<number> => new Promise((resolve) => requestAnimationFrame(resolve));
/** Holds the running change of both drawings at one moment, so a test never depends on when a frame was drawn. */
const at = (milliseconds: number): void => {
  for (const animation of host.getAnimations({ subtree: true })) {
    animation.pause();
    animation.currentTime = milliseconds;
  }
};
const settle = (): Promise<void> =>
  vi.waitFor(() => {
    expect(host.getAnimations({ subtree: true })).toHaveLength(0);
  });

const copy = (shown: "copy" | "check"): JSX.Element => (
  <TurningIcon size={16} icons={["copy", "check"]} shown={shown} />
);
const update = (shown: "refresh" | "check" | "alert", working = false): JSX.Element => (
  <TurningIcon size={20} icons={["refresh", "check", "alert"]} shown={shown} working={working} />
);

it("stands still when it first shows, with the one drawing its state names", async () => {
  await show(copy("copy"));
  expect(host.getAnimations({ subtree: true })).toHaveLength(0);
  expect([there("copy"), there("check")]).toEqual([1, 0]);
  expect(host.querySelector("svg")?.getAttribute("data-icon")).toBe("copy");
  // Nothing of the tick is painted, not even the dot a square end draws for a line without length.
  expect(getComputedStyle(face("check").querySelector("[data-part-line]") as Element).opacity).toBe("0");
});

it("folds the one into the point the other opens out of, and never shows two whole drawings", async () => {
  await show(copy("copy"));
  await frame();
  await show(copy("check"));
  at(60);
  const sheet = getComputedStyle(face("copy").querySelector("[data-part]") as Element);
  expect(Number.parseFloat(sheet.scale)).toBeLessThan(0.7);
  expect(sheet.transformOrigin).toBe("6.25px 12px");
  expect(there("copy") + there("check")).toBeCloseTo(1, 2);
  at(200);
  expect(sheet.opacity).toBe("0");
  expect(getComputedStyle(face("check").querySelector("[data-part-line]") as Element).opacity).toBe("1");
});

it("turns round from where it is drawn when the state changes back midway", async () => {
  await show(copy("copy"));
  await frame();
  await show(copy("check"));
  // Followed over drawn frames and not on a held clock: Firefox starts the way back of a paused transition at its end.
  let last = { time: await frame(), value: there("check") };
  let turned = false;
  let fastest = 0;
  while (!turned || last.value > 0.01) {
    if (!turned && last.value > 0.3) {
      turned = true;
      await show(copy("copy"));
    }
    const time = await frame();
    const value = there("check");
    // How much of the drawing changes in the time of one frame. A jump back to the other icon would be 0.3 or more.
    fastest = Math.max(fastest, Math.abs(value - last.value) / Math.max(1, (time - last.time) / 16.7));
    expect(there("copy") + value).toBeCloseTo(1, 1);
    last = { time, value };
  }
  expect(fastest).toBeLessThan(0.2);
});

it("turns the sign while the action runs, five rounds at most, and brings it on to rest with the answer", async () => {
  await show(update("refresh"));
  await frame();
  await show(update("refresh", true));
  const turning = face("refresh").getAnimations()[0] as Animation;
  const { duration, iterations } = (turning.effect as KeyframeEffect).getTiming();
  expect(iterations).toBe(1);
  // Less than the five seconds a movement beside other content may take (WCAG 2.2.2).
  expect(duration as number).toBeLessThan(5000);
  at((duration as number) / 2);
  const drawn = angle();
  expect(drawn).toBeGreaterThan(360);
  await show(update("check"));
  at(0);
  expect(angle()).toBeCloseTo(drawn, 0);
  at(459);
  const rest = angle();
  expect(rest).toBeGreaterThan(drawn);
  // Where it stops it looks as it does at rest.
  expect(Math.abs(rest - Math.round(rest / 180) * 180)).toBeLessThan(1);
});

it("shows each state at once under reduced motion", async () => {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) => ({ matches: query.includes("reduce"), addEventListener() {}, removeEventListener() {} }) as never,
  );
  await show(update("refresh", true));
  expect(face("refresh").getAnimations()).toHaveLength(0);
  expect(angle()).toBe(0);
});

function Panel(): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        class="opener"
        onClick={() => {
          setOpen(true);
        }}
      />
      <DetailDialog
        open={open}
        title="How it's measured"
        onClose={() => {
          setOpen(false);
        }}
      >
        <p>Text</p>
      </DetailDialog>
    </>
  );
}

it("turns the chevron of a row into the cross that closes its panel, and back when the panel leaves", async () => {
  await show(<Panel />);
  await act(() => {
    (host.querySelector(".opener") as HTMLButtonElement).click();
  });
  const panel = host.querySelector("dialog") as HTMLDialogElement;
  const close = panel.querySelector(".detail-dialog-close") as HTMLButtonElement;
  const icon = close.querySelector("svg") as SVGSVGElement;
  const cross = (): number => Number(getComputedStyle(icon).getPropertyValue("--cross"));
  await vi.waitFor(() => {
    expect(panel.open).toBe(true);
  });
  expect(cross()).toBeLessThan(0.5);
  await vi.waitFor(
    () => {
      expect(cross()).toBe(1);
    },
    { timeout: 3000 },
  );
  await act(() => {
    close.click();
  });
  // It turns while the panel leaves and does not snap.
  const back = icon.getAnimations()[0] as Animation;
  expect((back.effect as KeyframeEffect).getTiming().duration as number).toBeGreaterThan(150);
  back.pause();
  back.currentTime = 20;
  expect(cross()).toBeGreaterThan(0.05);
  expect(cross()).toBeLessThan(1);
  back.play();
  await vi.waitFor(
    () => {
      expect(panel.open).toBe(false);
    },
    { timeout: 3000 },
  );
  await settle();
});

it("takes the tint behind a panel back from the strength it has, when the panel closes while it opens", async () => {
  await show(<Panel />);
  const panel = host.querySelector("dialog") as HTMLDialogElement;
  // Slow enough to be read on a busy machine, and set before the panel opens: a change that has started keeps its time.
  // The tint's own animation is not listed in every engine.
  for (const time of ["--time-arrival", "--dialog-exit"]) panel.style.setProperty(time, "20s");
  await act(() => {
    (host.querySelector(".opener") as HTMLButtonElement).click();
  });
  const tint = (): number => Number(getComputedStyle(panel, "::backdrop").opacity);
  // Well past what is asked below: from the press on it fades, so a tint only just there would already be under it.
  await vi.waitFor(
    () => {
      expect(tint()).toBeGreaterThan(0.2);
    },
    { timeout: 10_000 },
  );
  await act(() => {
    (panel.querySelector(".detail-dialog-close") as HTMLButtonElement).click();
  });
  const drawn = tint();
  expect(drawn).toBeGreaterThan(0.1);
  expect(drawn).toBeLessThan(0.9);
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(tint()).toBeLessThan(drawn + 0.05);
  expect(tint()).toBeGreaterThan(drawn / 2);
});
