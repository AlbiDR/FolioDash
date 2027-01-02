// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { createRef, render } from "preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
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
import { PrivacyProvider } from "../../presentation/privacy/privacy";
import { AppTopbar } from "../app-chrome";
import { type StagedWords, stagesOf } from "../../shared/ui/words/length-stages";
import type { Session } from "../session/session";

const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
document.body.style.margin = "0";
// The button for the latest version is made in the released app only, and a phone leaves it out.
beforeEach(() => {
  vi.stubEnv("PROD", true);
});
afterEach(() => {
  render(null, host);
  vi.unstubAllEnvs();
});

/** The longest of the short words, in the header of a screen with a way back, where they have the least room. */
const ATTENTION: StagedWords = ["Sheet needs attention", "Needs attention"];

/** The one status that is a button: a button centers its words, a link does not. */
const TAP: StagedWords = ["Saved on this device · tap to sync", "Tap to sync"];
const reconnect = vi.fn();

function draw(title: StagedWords, source: StagedWords | null, leaveDemo: (() => void) | null = null): void {
  render(
    <div class="content">
      <div class="content-inner">
        <PrivacyProvider hidden={false}>
          <AppTopbar
            header={createRef<HTMLElement>()}
            wide={false}
            route={{ name: "checkpoints" }}
            pageTitle={title}
            back={{ label: "Back to Portfolio", to: "#overview" }}
            data={
              {
                mode: "signed-in",
                connection: source === TAP ? "waiting" : "connected",
              } as unknown as SessionState
            }
            source={source}
            reviewLocked={false}
            session={{ reconnect } as unknown as Session}
            pageMotion={{ finish: () => undefined } as unknown as ReturnType<typeof usePageMotion>}
            updateReady={false}
            updatedTo={null}
            leaveDemo={leaveDemo}
          />
        </PrivacyProvider>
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
  if (host.querySelector(".update-now") !== null) found.push("the button for the latest version is there");
  const themes = [".theme-split", ".theme-one"].filter((one) => boxOf(one).width > 0);
  if (themes.length !== 1) found.push(`${String(themes.length)} theme controls show`);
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
    [["September 2026", "Sep 2026"], false],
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

/** The gap in pixels between the dot and the first letter of the words that are drawn. */
function gapAfterDot(): number {
  const line = host.querySelector(".status-chip .length-stages") as HTMLElement;
  const full = line.querySelector(":scope > .length-stages-words") as HTMLElement;
  const last = line.querySelector(".length-stages-last") as HTMLElement;
  const shortened = full.getBoundingClientRect().top >= line.getBoundingClientRect().bottom - 1;
  const box = (shortened ? last : full).getBoundingClientRect();
  // The shorter words are generated content, which no range can measure: a copy of them says how wide they are.
  const copy = document.createElement("span");
  copy.style.cssText = "position:absolute;white-space:nowrap";
  copy.textContent = shortened ? (last.dataset["words"] ?? "") : full.textContent;
  line.append(copy);
  const { width } = copy.getBoundingClientRect();
  copy.remove();
  const spare = Math.max(0, box.width - width);
  const align = getComputedStyle(shortened ? last : full).textAlign;
  return box.left + (align === "center" ? spare / 2 : align === "start" ? 0 : spare) - boxOf(".status-dot").right;
}

it("keeps the words beside the dot, also where the status is a button, and a tap syncs", async () => {
  const wrong: string[] = [];
  for (const source of [TAP, ATTENTION]) {
    draw("Portfolio", source);
    for (let width = 320; width <= 440; width += 6) {
      await page.viewport(width, 700);
      const gap = gapAfterDot();
      if (gap > 12)
        wrong.push(`${stagesOf(source).at(-1) ?? ""} at ${String(width)}px: ${gap.toFixed(0)}px after the dot`);
    }
  }
  expect(wrong).toEqual([]);
  draw("Portfolio", TAP);
  await userEvent.click(host.querySelector(".status-chip") as HTMLElement);
  expect(reconnect).toHaveBeenCalledOnce();
});

it("never breaks a title of one word, with or without a status", async () => {
  draw("Checkpoints", null);
  const broken: number[] = [];
  for (let width = 320; width <= 440; width += 1) {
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

it("keeps the bar of the smallest phone on one row, with one button that goes through the three themes", async () => {
  localStorage.removeItem("foliodash.theme.v1");
  await page.viewport(414, 700);
  draw("Checkpoints", ATTENTION);
  const wide = boxOf(".topbar").height;
  await page.viewport(320, 700);
  expect(boxOf(".topbar").height).toBe(wide);
  const theme = host.querySelector(".theme-one") as HTMLButtonElement;
  // Pressed as soon as the button says the new theme, while that one is still spreading: each press goes on to the next.
  for (const says of [
    "Theme: Auto. Switch to light",
    "Theme: light. Switch to dark",
    "Theme: dark. Switch to Auto",
    "Theme: Auto. Switch to light",
  ]) {
    await vi.waitFor(() => {
      expect(theme.getAttribute("aria-label")).toBe(says);
    });
    await userEvent.click(theme);
  }
  await vi.waitFor(() => {
    expect(document.documentElement.matches("[data-theme-reveal]")).toBe(false);
  });
  localStorage.removeItem("foliodash.theme.v1");
  document.documentElement.removeAttribute("data-theme");
});
