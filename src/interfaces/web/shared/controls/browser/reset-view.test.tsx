import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import "../../../app/styles/page-chrome.css";
import "../../ui/motion/state-icons.css";
import { ResetView } from "../actions/reset-view";

const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
afterEach(() => {
  render(null, host);
});

it("is out of sight, out of reach and silent while the view is at its default", () => {
  render(<ResetView active={false} label="Reset chart inspection" onReset={() => undefined} />, host);
  const button = host.querySelector("button") as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  expect(button.getAttribute("aria-hidden")).toBe("true");
  expect(button.title).toBe("");
  expect(getComputedStyle(button).opacity).toBe("0");
});

it("appears with its label and tooltip once the view is chosen, and resets on a press", async () => {
  const onReset = vi.fn();
  render(<ResetView active label="Reset chart inspection" onReset={onReset} />, host);
  const button = host.querySelector("button") as HTMLButtonElement;
  expect(button.disabled).toBe(false);
  expect(button.getAttribute("aria-hidden")).toBeNull();
  expect(button.getAttribute("aria-label")).toBe("Reset chart inspection");
  expect(button.title).toBe("Reset chart inspection");
  await vi.waitFor(() => {
    expect(getComputedStyle(button).opacity).toBe("1");
  });
  await userEvent.click(button);
  expect(onReset).toHaveBeenCalledOnce();
});

it("sends a whole ripple for each of two resets that follow each other closely", async () => {
  render(<ResetView active label="Reset chart inspection" onReset={() => undefined} />, host);
  const button = host.querySelector("button") as HTMLButtonElement;
  const ripple = (): Animation | undefined =>
    button
      .getAnimations({ subtree: true })
      .find((animation) => (animation as CSSAnimation).animationName === "reset-ripple");
  button.click();
  const first = ripple();
  expect(first).toBeDefined();
  first?.finish();
  await new Promise((resolve) => setTimeout(resolve, 700));
  button.click();
  const second = ripple();
  expect(second).toBeDefined();
  expect(second).not.toBe(first);
  // The time of the first one's end: the second one is not taken off with it.
  await new Promise((resolve) => setTimeout(resolve, 600));
  expect(button.dataset["resetting"]).toBe("");
});
