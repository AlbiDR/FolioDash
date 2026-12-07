import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { PrivacyProvider, useMaskedAmountInput } from "../privacy/privacy";
import { MASK } from "../privacy/privacy-choice";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

function Field(props: { readonly typed: string; readonly own?: () => void }) {
  const maskedAmount = useMaskedAmountInput(props.own);
  return <input aria-label="Amount" {...maskedAmount(props.typed)} />;
}

function field(): HTMLInputElement {
  const input = host.querySelector("input");
  if (input === null) throw new Error("no field rendered");
  return input;
}

it("shows only the mask while amounts are hidden, whatever was typed", () => {
  render(
    <PrivacyProvider hidden={true}>
      <Field typed="12.345,67" />
    </PrivacyProvider>,
    host,
  );
  expect(field().value).toBe(MASK);
  expect(field().readOnly).toBe(true);
  expect(field().getAttribute("aria-readonly")).toBe("true");
  expect(host.innerHTML).not.toContain("12.345");
});

it("shows what was typed and lets it be edited while amounts are shown", () => {
  const reveal = vi.fn();
  render(
    <PrivacyProvider hidden={false} onReveal={reveal}>
      <Field typed="12.345,67" />
    </PrivacyProvider>,
    host,
  );
  expect(field().value).toBe("12.345,67");
  expect(field().readOnly).toBe(false);
  field().click();
  expect(reveal).not.toHaveBeenCalled();
});

it("shows the amounts again when a hidden field is pressed", () => {
  const reveal = vi.fn();
  render(
    <PrivacyProvider hidden={true} onReveal={reveal}>
      <Field typed="1" />
    </PrivacyProvider>,
    host,
  );
  field().click();
  expect(reveal).toHaveBeenCalledTimes(1);
});

it("uses the screen's own reveal when it passes one", () => {
  const provider = vi.fn();
  const own = vi.fn();
  render(
    <PrivacyProvider hidden={true} onReveal={provider}>
      <Field typed="1" own={own} />
    </PrivacyProvider>,
    host,
  );
  field().click();
  expect(own).toHaveBeenCalledTimes(1);
  expect(provider).not.toHaveBeenCalled();
});
