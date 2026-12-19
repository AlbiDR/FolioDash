import { render } from "preact";
import { useState } from "preact/hooks";
import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../shared/tokens.css";
import "../../app/styles/controls-and-charts.css";
import { PrivacyProvider } from "../privacy/privacy";
import { RevealGate } from "../privacy/reveal-gate";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

function Screen(props: { readonly onUse: () => void }): preact.JSX.Element {
  const [hidden, setHidden] = useState(true);
  return (
    <PrivacyProvider
      hidden={hidden}
      onReveal={() => {
        setHidden(false);
      }}
    >
      <RevealGate revealClass="primary">
        {(gated) => (
          <button {...gated} id="use" class="primary" type="button" disabled={hidden} onClick={props.onUse}>
            Use these amounts
          </button>
        )}
      </RevealGate>
    </PrivacyProvider>
  );
}

it("stands in for the action while amounts are hidden, then shows them and hands the focus to the action", async () => {
  const onUse = vi.fn();
  render(<Screen onUse={onUse} />, host);
  const gate = host.querySelector(".reveal-gate") as HTMLElement;
  const action = host.querySelector("#use") as HTMLButtonElement;
  const show = host.querySelector(".reveal-gate-show") as HTMLButtonElement;
  expect(show.textContent).toBe("Show amounts");
  expect(show.className).toContain("primary");
  expect(getComputedStyle(action).visibility).toBe("hidden");
  expect(action.getAttribute("aria-hidden")).toBe("true");
  expect(action.tabIndex).toBe(-1);
  const width = gate.getBoundingClientRect().width;

  await userEvent.click(show);
  await vi.waitFor(() => {
    expect(document.activeElement).toBe(action);
  });
  expect(getComputedStyle(show).visibility).toBe("hidden");
  expect(show.getAttribute("aria-hidden")).toBe("true");
  expect(show.disabled).toBe(true);
  expect(action.getAttribute("aria-hidden")).toBe("false");
  // One cell for both, so the row keeps its size.
  expect(gate.getBoundingClientRect().width).toBe(width);
  await userEvent.click(action);
  expect(onUse).toHaveBeenCalledOnce();
});
