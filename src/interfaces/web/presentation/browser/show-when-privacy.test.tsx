import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import "../../shared/tokens.css";
import "../../shared/ui/motion/layers.css";
import { toEuroCents } from "../../../../core/values/money";
import { ShowWhen } from "../../shared/ui/show-when";
import { Amount, PrivacyProvider } from "../privacy/privacy";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

function show(cents: number | null, hidden: boolean): void {
  render(
    <PrivacyProvider hidden={hidden}>
      <ShowWhen value={cents === null ? null : toEuroCents(cents)}>{(amount) => <Amount cents={amount} />}</ShowWhen>
    </PrivacyProvider>,
    host,
  );
}

it("masks an amount at once when amounts are hidden while it is leaving", async () => {
  show(123_456, false);
  expect(host.textContent).toContain("1.234,56");
  show(null, false);
  expect(host.querySelector(".presence")?.getAttribute("data-present")).toBe("false");
  expect(host.textContent).toContain("1.234,56");

  show(null, true);
  // Waits only for the redraw, far less than the exit takes: the amount is still leaving, and already masked.
  await Promise.resolve();
  expect(host.querySelector(".presence")?.getAttribute("data-present")).toBe("false");
  expect(host.querySelector(".amount")?.classList.contains("masked")).toBe(true);
  expect(host.textContent).not.toContain("1.234,56");

  await vi.waitFor(
    () => {
      expect(host.querySelector(".presence")).toBeNull();
    },
    { timeout: 5000 },
  );
});

it("shows an amount of zero, which is a figure", () => {
  show(0, false);
  expect(host.textContent).toContain("0,00");
});
