// The app loads preact/compat, so the hook is tested with it.
import "preact/compat";
import "../../../shared/tokens.css";
import { render } from "preact";
import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import { afterEach, expect, it, vi } from "vitest";
import { useSplitLists } from "../statements/use-split-lists";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

function Lists(): JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  useSplitLists(box, "");
  return (
    <div ref={box} class="lists">
      <style>
        {".lists[data-split] { display: grid; grid-template-columns: 1fr 1fr; } .lists > style { display: none }"}
      </style>
      {[1, 2].map((list) => (
        <table key={list} style={{ width: "100%" }}>
          <tbody>
            <tr>
              <td style={{ height: "100px" }}>{list}</td>
            </tr>
          </tbody>
        </table>
      ))}
    </div>
  );
}

const rows = (): DOMRect => (host.querySelectorAll("tbody")[1] as HTMLElement).getBoundingClientRect();
const running = (): Animation[] => document.getAnimations().filter((animation) => host.contains(target(animation)));
const target = (animation: Animation): Element | null => (animation.effect as KeyframeEffect).target;
function freeze(share: number): void {
  for (const animation of running()) {
    animation.pause();
    animation.currentTime = share * Number(animation.effect?.getComputedTiming().duration);
  }
}

it("turns the two lists back from where they are drawn when the width is crossed again midway", async () => {
  host.style.width = "900px";
  render(<Lists />, host);
  const box = host.querySelector(".lists") as HTMLElement;
  await vi.waitFor(() => {
    expect(box.hasAttribute("data-split")).toBe(true);
  });
  await new Promise(requestAnimationFrame);
  host.style.width = "600px";
  await vi.waitFor(() => {
    expect(running().length).toBeGreaterThan(0);
  });
  freeze(0.25);
  const midway = rows();
  const first = running();
  // The width goes back while the move stands there.
  host.style.width = "900px";
  await vi.waitFor(() => {
    expect(box.hasAttribute("data-split")).toBe(true);
    expect(running().some((animation) => !first.includes(animation))).toBe(true);
  });
  freeze(0);
  expect(rows().top - box.getBoundingClientRect().top).toBeCloseTo(midway.top - box.getBoundingClientRect().top, -1);
  expect(rows().width).toBeCloseTo(midway.width, -1);
});
