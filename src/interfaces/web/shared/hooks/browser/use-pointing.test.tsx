// The app loads preact/compat, so the hook is tested with it.
import "preact/compat";
import { render } from "preact";
import type { JSX } from "preact";
import { userEvent } from "vitest/browser";
import { afterEach, beforeEach, expect, it } from "vitest";
import { usePointing } from "../use-pointing";

const host = document.createElement("div");
document.body.append(host);
let said: (string | null)[] = [];

function List(): JSX.Element {
  const pointing = usePointing<string>((key) => {
    said.push(key);
  });
  return (
    <ul style={{ display: "grid", gap: "30px", width: "200px", margin: "60px", padding: 0 }}>
      {["one", "two"].map((key) => (
        <li key={key} {...pointing(key)} style={{ height: "40px" }}>
          <button type="button">{key}</button>
        </li>
      ))}
    </ul>
  );
}

const at = (selector: string): HTMLElement => host.querySelector(selector) as HTMLElement;
const pointer = (type: string, on: HTMLElement, pointerType: string): void => {
  on.dispatchEvent(new PointerEvent(type, { pointerType }));
};

beforeEach(() => {
  said = [];
  render(<List />, host);
});
afterEach(() => {
  render(null, host);
});

it("tells the one used last, mouse or keyboard, and the other again when it lets go", async () => {
  await userEvent.keyboard("{Tab}");
  at("button").focus();
  expect(said.at(-1)).toBe("one");
  pointer("pointerenter", at("li:last-child"), "mouse");
  expect(said.at(-1)).toBe("two");
  pointer("pointerleave", at("li:last-child"), "mouse");
  expect(said.at(-1)).toBe("one");
  pointer("pointerenter", at("li"), "mouse");
  at("li:last-child button").focus();
  expect(said.at(-1)).toBe("two");
  at("li:last-child button").blur();
  expect(said.at(-1)).toBe("one");
});

it("lights nothing for a finger, nor keeps a pressed item lit once the mouse has gone", async () => {
  pointer("pointerenter", at("li"), "touch");
  expect(said).toEqual([]);
  await userEvent.click(at("li:last-child button"));
  await userEvent.unhover(at("li:last-child"));
  expect(said.at(-1)).toBe(null);
});
