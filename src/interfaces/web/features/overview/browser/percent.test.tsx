import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import "../../../shared/tokens.css";
import { Percent } from "../../../presentation/figures/signed-figures";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

it("shows a missing percentage as a dash named for a screen reader, never as a minus sign", () => {
  render(<Percent ratio={null} signed />, host);
  expect(host.textContent).toBe("-");
  expect(host.querySelector('[role="img"]')?.getAttribute("aria-label")).toBe("No percentage");
  render(<Percent ratio={0.125} signed />, host);
  expect(host.querySelector('[role="img"]')).toBeNull();
});
