import { afterEach, expect, it } from "vitest";
import { copyPlainFigures } from "../copy-figures";

const host = document.createElement("p");
afterEach(() => {
  window.getSelection()?.removeAllRanges();
  host.remove();
});

/** What the copy of the selected text puts on the clipboard, or null when the browser is left to do it. */
function copied(text: string): string | null {
  host.textContent = text;
  document.body.append(host);
  window.getSelection()?.selectAllChildren(host);
  // A made event: not every engine lets a script read back the clipboard data of one.
  let put: string | null = null;
  const event = new Event("copy", { cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: { setData: (_type: string, data: string) => (put = data) } });
  copyPlainFigures(event as ClipboardEvent);
  return event.defaultPrevented ? put : null;
}

it("copies an amount without the upper dot, so another program reads it as a number", () => {
  expect(copied("12\u02d9345,67€")).toBe("12345,67€");
});

it("leaves text without the upper dot to the browser", () => {
  expect(copied("12,50€ on 3 March")).toBeNull();
});
