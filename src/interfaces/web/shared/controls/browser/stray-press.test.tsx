import "../actions/press-reach.css";
import { userEvent } from "vitest/browser";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { guardStrayPresses } from "../actions/stray-press";

const host = document.createElement("div");
// The enlarged face of a pressed control reaches over its neighbour (press-reach.css).
host.className = "shell";
document.body.append(host);
let stop = (): void => undefined;
beforeEach(() => {
  stop = guardStrayPresses();
});
afterEach(() => {
  stop();
  host.replaceChildren();
});

function button(name: string, top: number, pressed: () => void): HTMLButtonElement {
  const made = document.createElement("button");
  made.textContent = name;
  made.style.cssText = `position: fixed; left: 20px; top: ${String(top)}px; width: 120px; height: 40px`;
  made.addEventListener("click", pressed);
  host.append(made);
  return made;
}

it("drops a second press on something that appeared under the first", async () => {
  const answered = vi.fn();
  const ask = button("Ask", 100, () => {
    ask.remove();
    button("Yes", 100, answered);
  });
  // One real double click: two clicks sent one by one drift apart on a busy machine, until they are no double click.
  await userEvent.dblClick(ask);
  expect(host.querySelector("button")?.textContent).toBe("Yes");
  expect(answered).not.toHaveBeenCalled();
});

it("takes the same press once the time of a double click has passed", async () => {
  const answered = vi.fn();
  const ask = button("Ask", 100, () => {
    ask.remove();
    button("Yes", 100, answered);
  });
  await userEvent.click(ask);
  await new Promise((done) => setTimeout(done, 550));
  await userEvent.click(host.querySelector("button") as HTMLButtonElement);
  expect(answered).toHaveBeenCalledTimes(1);
});

it("takes quick presses on one control, on its neighbour, and from a keyboard", async () => {
  const one = vi.fn();
  const two = vi.fn();
  const first = button("One", 100, one);
  const second = button("Two", 141, two);
  await userEvent.click(first);
  await userEvent.click(first);
  await userEvent.click(first, { position: { x: 60, y: 35 } });
  await userEvent.click(second, { position: { x: 60, y: 2 } });
  expect(one).toHaveBeenCalledTimes(3);
  expect(two).toHaveBeenCalledTimes(1);
  // The neighbour was there all along, so it answers even when the first control has gone.
  await new Promise((done) => setTimeout(done, 550));
  first.addEventListener("click", () => {
    first.remove();
  });
  await userEvent.click(first, { position: { x: 60, y: 35 } });
  await userEvent.click(second, { position: { x: 60, y: 2 } });
  expect(two).toHaveBeenCalledTimes(2);
  second.focus();
  await userEvent.keyboard("{Enter}");
  expect(two).toHaveBeenCalledTimes(3);
});
