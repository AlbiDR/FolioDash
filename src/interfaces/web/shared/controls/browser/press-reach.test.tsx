// The app loads preact/compat, so the buttons are tested with it.
import "preact/compat";
import "../../tokens.css";
import "../../ui/control-feedback.css";
import "../actions/press-reach.css";
import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Button } from "../actions/button";

const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
afterEach(() => {
  render(null, host);
});

it("keeps a press on the very edge of a wide button, which the press shrinks (UXC-14)", async () => {
  const pressed = vi.fn();
  render(
    <Button class="wide" onClick={pressed}>
      Save
    </Button>,
    host,
  );
  const button = host.querySelector("button") as HTMLButtonElement;
  button.style.cssText = "width: 400px; height: 48px";
  // Held long enough for the shrink to have happened before the release.
  await userEvent.click(button, { position: { x: 396, y: 23 }, delay: 250 });
  expect(pressed).toHaveBeenCalledOnce();
});
