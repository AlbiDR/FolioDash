import { render, type JSX } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import "../../tokens.css";
import "../motion/layers.css";
import { useDisclosureClose } from "../use-disclosure-close";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const contentHeight = (details: Element) => Number.parseFloat(getComputedStyle(details, "::details-content").blockSize);

it("opens with its content height animated where the engine supports it and with a short fade where it does not, never with neither", async () => {
  render(
    <details>
      <summary>More</summary>
      <p>Body</p>
    </details>,
    host,
  );
  const details = host.querySelector("details") as HTMLDetailsElement;
  const paragraph = details.querySelector("p") as HTMLElement;
  const animatesHeight = CSS.supports("interpolate-size: allow-keywords");
  // Style must be computed in the closed state first, or there is nothing for a transition to start from.
  if (animatesHeight) expect(contentHeight(details)).toBe(0);
  details.open = true;
  if (animatesHeight) {
    // The content box grows through heights between closed and fully open, and the child's own fade is switched off.
    await vi.waitFor(() => {
      const height = contentHeight(details);
      expect(height).toBeGreaterThan(0);
      expect(height).toBeLessThan(paragraph.getBoundingClientRect().height);
    });
    expect(getComputedStyle(paragraph).animationName).toBe("none");
  } else {
    // Without animated heights the panel opens at once and its content plays the short fade instead.
    expect(getComputedStyle(paragraph).animationName).toBe("disclosure-enter");
    expect(paragraph.getAnimations().map((animation) => (animation as CSSAnimation).animationName)).toContain(
      "disclosure-enter",
    );
  }
});

function ClosingDisclosure(props: { readonly open?: boolean }): JSX.Element {
  useDisclosureClose();
  return (
    <details open={props.open ?? true}>
      <summary>More</summary>
      <p style={{ blockSize: "200px", margin: 0 }}>Body</p>
    </details>
  );
}

/**
 * Renders with the effects run, so the click listener is attached before the first click. Effects run in a task after the
 * next frame, and Firefox can draw two frames before that task, so waiting for frames let a click toggle natively.
 */
async function mount(open = true): Promise<void> {
  await act(() => {
    render(<ClosingDisclosure open={open} />, host);
  });
}

const twoFrames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

it("closes with its height animated and stays open until it has shrunk, in every engine", async () => {
  await mount();
  const details = host.querySelector("details") as HTMLDetailsElement;
  const summary = details.querySelector("summary") as HTMLElement;
  const full = details.getBoundingClientRect().height;
  summary.click();
  // The panel keeps its room while it shrinks, so what is below it moves with it instead of jumping. An engine with
  // animated automatic heights shrinks the content box; one without (Safari 27.3, Firefox) animates the disclosure's
  // own height instead, so the close is animated in both.
  expect(details.open).toBe(true);
  expect(details.hasAttribute("data-closing")).toBe(true);
  await vi.waitFor(() => {
    const height = details.getBoundingClientRect().height;
    expect(height).toBeGreaterThan(summary.getBoundingClientRect().height + 1);
    expect(height).toBeLessThan(full - 1);
  });
  await vi.waitFor(() => {
    expect(details.open).toBe(false);
    expect(details.hasAttribute("data-closing")).toBe(false);
  });
  expect(details.getAnimations()).toHaveLength(0);
});

it("opens with its height animated where the engine cannot animate to an automatic height", async () => {
  if (CSS.supports("interpolate-size: allow-keywords")) return;
  await mount(false);
  const details = host.querySelector("details") as HTMLDetailsElement;
  const summary = details.querySelector("summary") as HTMLElement;
  const closed = details.getBoundingClientRect().height;
  summary.click();
  expect(details.open).toBe(true);
  // It passes through heights between closed and open (the paragraph alone is 200px), then rests at its own height.
  await vi.waitFor(() => {
    const height = details.getBoundingClientRect().height;
    expect(height).toBeGreaterThan(closed + 1);
    expect(height).toBeLessThan(closed + 199);
  });
  await vi.waitFor(() => {
    expect(details.getAnimations()).toHaveLength(0);
  });
  expect(details.getBoundingClientRect().height).toBeGreaterThanOrEqual(closed + 200);
  // Its content does not play its entrance once the height has arrived: that dropped the text 4px with a blur and a
  // fade from nothing as it settled (the maintainer's Safari, 2026-12-13).
  const paragraph = details.querySelector("p") as HTMLElement;
  await twoFrames();
  expect(paragraph.getAnimations()).toHaveLength(0);
  expect(getComputedStyle(paragraph).animationName).toBe("none");
});
