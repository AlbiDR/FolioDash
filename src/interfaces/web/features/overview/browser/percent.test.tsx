import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import "../../../shared/tokens.css";
import "../../../app/styles/typography-and-structure.css";
import { Percent, SignedPair } from "../../../presentation/figures/signed-figures";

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

it.each([0, null, 0.125, -0.125])(
  "shows a percentage of %s beside its amount as plain text, never on a fill",
  (ratio) => {
    render(<SignedPair cents={null} ratio={ratio} missingRatio="dash" />, host);
    const percent = host.querySelector<HTMLElement>(".figure-pair > :last-child");
    if (percent === null) throw new Error("No percentage");
    const style = getComputedStyle(percent);
    expect(style.backgroundColor).toBe("rgba(0, 0, 0, 0)");
    expect(style.paddingInline).toBe("0px");
  },
);
