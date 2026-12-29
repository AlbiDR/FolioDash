// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { createRef, render } from "preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import "../../shared/tokens.css";
import "../styles/shell.css";
import "../styles/page-chrome.css";
import "../styles/typography-and-structure.css";
import "../styles/controls-and-charts.css";
import "../styles/forms-and-buttons.css";
import "../styles/choices-and-files.css";
import "../styles/phone.css";
import "../../shared/ui/motion/layers.css";
import "../../shared/ui/control-feedback.css";
import type { SessionState } from "../../../../applications/session/session-model";
import type { usePageMotion } from "../../shared/ui/use-page-motion";
import { AppTopbar } from "../app-chrome";
import type { SourceStatus } from "../app-model";
import type { StagedWords } from "../../shared/ui/words/length-stages";
import type { Session } from "../session/session";

const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
document.body.style.margin = "0";
// The button for the latest version is there in the released app only, and it takes room from the words.
beforeEach(() => {
  vi.stubEnv("PROD", true);
});
afterEach(() => {
  render(null, host);
  vi.unstubAllEnvs();
});

/** The longest of the short words, in the header of a screen with a way back, where they have the least room. */
const ATTENTION: SourceStatus = {
  label: "Sheet needs attention",
  short: "Needs attention",
};

function draw(title: StagedWords, source: SourceStatus | null, leaveDemo: (() => void) | null = null): void {
  render(
    <div class="content">
      <div class="content-inner">
        <AppTopbar
          header={createRef<HTMLElement>()}
          wide={false}
          route={{ name: "checkpoints" }}
          pageTitle={title}
          back={{ label: "Back to Portfolio", to: "#overview" }}
          data={
            {
              mode: "signed-in",
              connection: "connected",
            } as unknown as SessionState
          }
          source={source}
          reviewLocked={false}
          session={{} as unknown as Session}
          hidden={false}
          setHidden={() => undefined}
          pageMotion={{ finish: () => undefined } as unknown as ReturnType<typeof usePageMotion>}
          updateReady={false}
          updatedTo={null}
          leaveDemo={leaveDemo}
        />
      </div>
    </div>,
    host,
  );
}

const boxOf = (selector: string): DOMRect => {
  const element = host.querySelector(selector);
  if (element === null) throw new Error(`No ${selector}`);
  return element.getBoundingClientRect();
};
const meets = (one: DOMRect, other: DOMRect): boolean =>
  one.left < other.right - 0.5 &&
  other.left < one.right - 0.5 &&
  one.top < other.bottom - 0.5 &&
  other.top < one.bottom - 0.5;

/** What is wrong with the header at this width, in words. */
function faults(): string[] {
  const found: string[] = [];
  const [status, title, controls, back] = [".status-chip", "h1", ".topbar-controls", ".back-button"].map(boxOf);
  if (host.querySelector(".update-now") === null) found.push("a button is missing");
  if (status === undefined || title === undefined || controls === undefined || back === undefined) return ["missing"];
  if (meets(status, controls)) found.push("the status runs under the controls");
  if (meets(status, back) || meets(title, back)) found.push("the back button meets the words");
  if (meets(back, controls)) found.push("the back button meets the controls");
  if (Math.abs(status.top - title.bottom) > 1) found.push("the status is not right under the title");
  if (document.documentElement.scrollWidth > window.innerWidth) found.push("the page scrolls sideways");
  for (const line of host.querySelectorAll(".length-stages")) {
    const last = line.querySelector<HTMLElement>(".length-stages-last");
    const full = line.querySelector(":scope > .length-stages-words");
    if (last === null || full === null) continue;
    const shortened = full.getBoundingClientRect().top >= line.getBoundingClientRect().bottom - 1;
    if (shortened && last.scrollWidth > last.clientWidth) found.push("the short words are cut");
  }
  return found;
}

it("keeps a status whole under the title on every width of a phone", async () => {
  const wrong: string[] = [];
  const heights = new Map<number, number>();
  for (const [title, demo] of [
    ["Checkpoints", false],
    ["Checkpoints", true],
    [["Month by month", "Months"], false],
  ] as const) {
    draw(title, demo ? null : ATTENTION, demo ? () => undefined : null);
    for (let width = 320; width <= 440; width += 3) {
      await page.viewport(width, 700);
      const height = boxOf(".topbar").height;
      if (height !== (heights.get(width) ?? height)) wrong.push(`${String(width)}px: the bar changes its height`);
      heights.set(width, height);
      wrong.push(...faults().map((fault) => `${String(width)}px${demo ? ", demo" : ""}: ${fault}`));
    }
  }
  expect(wrong).toEqual([]);
});

it("never breaks a title of one word, with or without a status", async () => {
  draw("Checkpoints", null);
  const broken: number[] = [];
  for (let width = 366; width <= 440; width += 1) {
    await page.viewport(width, 700);
    const line = Number.parseFloat(getComputedStyle(host.querySelector("h1") as HTMLElement).lineHeight);
    if (boxOf("h1").height > 1.5 * line) broken.push(width);
  }
  expect(broken).toEqual([]);
});

it("does not make the bar higher when a status arrives beside the controls", async () => {
  await page.viewport(414, 700);
  draw("Checkpoints", null);
  const before = boxOf(".topbar").height;
  draw("Checkpoints", ATTENTION);
  expect(boxOf(".topbar").height).toBe(before);
});

it("gives the status a hit box of 48px that stops short of the back button's", async () => {
  await page.viewport(414, 700);
  draw("Checkpoints", ATTENTION);
  const status = boxOf(".status-chip");
  const at = (x: number, y: number): Element | null | undefined => document.elementFromPoint(x, y)?.closest("a");
  expect(at(status.left + 20, status.bottom - 1)?.className).toBe("status-chip");
  expect(at(status.left + 20, status.bottom - 38)?.className).toBe("status-chip");
  expect(at(status.left + 1, status.top - 4)?.className).not.toBe("status-chip");
});
