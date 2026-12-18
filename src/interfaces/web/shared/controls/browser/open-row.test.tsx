import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../tokens.css";
import "../../ui/motion/state-content.css";
import "../../ui/motion/screens.css";
import { OpenRow } from "../open-row";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

const row = (): HTMLButtonElement => host.querySelector("button.open-row") as HTMLButtonElement;

it("is one button holding the screen's own parts, with the chevron last", async () => {
  let opened = 0;
  render(
    <OpenRow
      class="synthetic-row"
      controls="synthetic-panel"
      onClick={() => {
        opened += 1;
      }}
    >
      <span>Add earlier history</span>
    </OpenRow>,
    host,
  );
  expect(row().type).toBe("button");
  expect([...row().classList]).toEqual(["open-row", "synthetic-row"]);
  expect(row().getAttribute("aria-controls")).toBe("synthetic-panel");
  expect([...row().children].map((child) => child.localName)).toEqual(["span", "svg"]);
  expect(row().lastElementChild?.getAttribute("aria-hidden")).toBe("true");
  expect(row().lastElementChild?.getAttribute("width")).toBe("16");
  await userEvent.click(row());
  expect(opened).toBe(1);
});

it("says which item is open, and a disabled row opens nothing", () => {
  let opened = 0;
  render(
    <OpenRow
      pressed
      disabled
      size={18}
      onClick={() => {
        opened += 1;
      }}
    >
      <span>Mon 14</span>
    </OpenRow>,
    host,
  );
  expect(row().getAttribute("aria-pressed")).toBe("true");
  expect(row().lastElementChild?.getAttribute("width")).toBe("18");
  row().click();
  expect(opened).toBe(0);
});

it("tints and leans its chevron toward what opens on keyboard focus", async () => {
  render(
    <>
      <button type="button">Before</button>
      <OpenRow
        onClick={() => {
          return;
        }}
      >
        <span>16 December 2026</span>
      </OpenRow>
    </>,
    host,
  );
  // Tab, as a person does. WebKit's Tab skips buttons, as Safari's does unless a setting is on, so there the focus is
  // asked to show as keyboard focus.
  (host.firstElementChild as HTMLButtonElement).focus();
  await userEvent.tab();
  if (document.activeElement !== row()) row().focus({ focusVisible: true });
  await settle();
  expect(row().matches(":focus-visible")).toBe(true);
  await expect.poll(() => getComputedStyle(row()).backgroundColor).not.toBe(getComputedStyle(host).backgroundColor);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  await expect.poll(() => getComputedStyle(row().lastElementChild as Element).translate).toBe(reduced ? "none" : "2px");
});
