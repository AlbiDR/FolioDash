import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import "../../tokens.css";
import { YesOrNo } from "../../controls/choices/yes-or-no";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});
const buttons = (): HTMLButtonElement[] => [...host.querySelectorAll("button")];

it("names the pair by its question and answers nothing itself", () => {
  render(<YesOrNo question="Did you sell all of it?" value="" onAnswer={vi.fn()} />, host);
  expect(host.querySelector("[role=group]")?.getAttribute("aria-label")).toBe("Did you sell all of it?");
  expect(buttons().map((button) => button.textContent)).toEqual(["Yes", "No"]);
  expect(buttons().map((button) => button.getAttribute("aria-pressed"))).toEqual(["false", "false"]);
  expect(buttons().map((button) => button.tabIndex)).toEqual([0, -1]);
});

it("shows the answer given and reports the one pressed", () => {
  const answer = vi.fn();
  render(<YesOrNo question="Did you sell all of it?" value="no" onAnswer={answer} />, host);
  expect(buttons()[1]?.getAttribute("aria-pressed")).toBe("true");
  buttons()[0]?.click();
  expect(answer).toHaveBeenCalledExactlyOnceWith("yes");
});
