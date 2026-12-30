// The app loads preact/compat, which changes how some field events are named, so the field is tested with it.
import "preact/compat";
import { render } from "preact";
import { useState } from "preact/hooks";
import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../shared/tokens.css";
import "../../app/styles/forms-and-buttons.css";
import "../../shared/ui/motion/layers.css";
import "../../shared/ui/motion/state-fields.css";
import { AmountField, isUnusableAmount } from "../amount-field";
import { PrivacyProvider } from "../privacy/privacy";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const ERROR = "Use a non-negative amount, for example 12,50.";

/** A screen with one amount that is judged as it is typed, as Expenses does. */
function Screen(props: { readonly start?: string; readonly sign?: boolean }) {
  const [value, setValue] = useState(props.start ?? "");
  const [hidden, setHidden] = useState(false);
  const wrong = value.trim() !== "" && isUnusableAmount(value);
  return (
    <PrivacyProvider
      hidden={hidden}
      onReveal={() => {
        setHidden(false);
      }}
    >
      <AmountField
        id="synthetic"
        label="Synthetic amount"
        currency={props.sign === true ? "sign" : "label"}
        value={value}
        error={wrong ? ERROR : undefined}
        hint="Synthetic hint."
        emptyMeans="Left empty counts as 0,00."
        describedBy="group-help"
        onInput={setValue}
      />
      <button
        type="button"
        onClick={() => {
          setHidden(true);
        }}
      >
        Hide
      </button>
      <button
        type="button"
        onClick={() => {
          setValue("abc");
        }}
      >
        Break
      </button>
    </PrivacyProvider>
  );
}

const input = (): HTMLInputElement => host.querySelector("input") as HTMLInputElement;
const press = (name: string): void => {
  [...host.querySelectorAll("button")].find((button) => button.textContent === name)?.click();
};
/** The shakes running on an element: the only motion here that moves it with `transform`. */
const shakes = (element: Element): number =>
  element
    .getAnimations()
    .filter((animation) =>
      (animation.effect as KeyframeEffect).getKeyframes().some((frame) => String(frame["transform"]).includes("6px")),
    ).length;

it("tells unusable amounts from usable ones", () => {
  for (const text of ["", "abc", "12.500", "-1,00"]) expect(isUnusableAmount(text)).toBe(true);
  for (const text of ["0", "12,50", "12.5", "1˙000,50"]) expect(isUnusableAmount(text)).toBe(false);
});

it("names the amount and its currency, and links only the texts that are shown", async () => {
  render(<Screen />, host);
  expect(input().labels?.[0]?.textContent).toBe("Synthetic amount (EUR)");
  expect(input().getAttribute("aria-invalid")).toBe("false");
  expect(input().getAttribute("aria-describedby")).toBe("group-help synthetic-hint");
  press("Break");
  await vi.waitFor(() => {
    expect(input().getAttribute("aria-invalid")).toBe("true");
  });
  expect(input().getAttribute("aria-describedby")).toBe("synthetic-error group-help synthetic-hint");
  expect(host.querySelector("#synthetic-error")?.textContent).toBe(ERROR);
});

it("shows the error while typing but shakes only once the amount is committed", async () => {
  render(<Screen />, host);
  await userEvent.click(input());
  await userEvent.keyboard("12x");
  await vi.waitFor(() => {
    expect(host.querySelector("#synthetic-error")).not.toBeNull();
  });
  expect(shakes(input())).toBe(0);
  await userEvent.tab();
  expect(shakes(input())).toBe(1);
  await vi.waitFor(() => {
    expect(shakes(input())).toBe(0);
  });
  // It comes to rest exactly where it was, and the error stays until the amount is corrected.
  expect(getComputedStyle(input()).transform).toBe("none");
  expect(host.querySelector("#synthetic-error")).not.toBeNull();
});

it("shakes for a wrong amount confirmed with Enter, once", async () => {
  render(<Screen />, host);
  await userEvent.click(input());
  await userEvent.keyboard("12x{Enter}");
  expect(shakes(input())).toBe(1);
  await vi.waitFor(() => {
    expect(shakes(input())).toBe(0);
  });
  await userEvent.tab();
  expect(shakes(input())).toBe(0);
});

it("shakes the whole box when the box draws the edge", async () => {
  render(<Screen sign />, host);
  expect(input().labels?.[0]?.textContent).toBe("Synthetic amount");
  expect(host.querySelector(".amount-unit")?.textContent.trim()).toBe("€");
  press("Break");
  await vi.waitFor(() => {
    expect(shakes(host.querySelector(".amount-field") as Element)).toBe(1);
  });
  expect(shakes(input())).toBe(0);
});

it("does not shake for an error that was there when the screen opened", async () => {
  render(<Screen start="abc" />, host);
  await new Promise((done) => requestAnimationFrame(done));
  expect(shakes(input())).toBe(0);
});

it("hides a typed amount at once, and Enter or Space shows it again without typing", async () => {
  for (const key of ["{Enter}", " "]) {
    render(<Screen start="1˙234,56" />, host);
    press("Hide");
    await vi.waitFor(() => {
      expect(input().readOnly).toBe(true);
    });
    expect(host.innerHTML).not.toContain("1˙234,56");
    expect(input().value).not.toContain("1");
    input().focus();
    await userEvent.keyboard(key);
    await vi.waitFor(() => {
      // Plain, because the person is in the box.
      expect(input().value).toBe("1234,56");
    });
    render(null, host);
  }
});

it("masks a placeholder that holds an amount while amounts are hidden", () => {
  const draw = (hidden: boolean) => {
    render(
      <PrivacyProvider hidden={hidden} onReveal={() => undefined}>
        <AmountField id="last" label="Synthetic value" value="" placeholder="1˙234,56" onInput={() => undefined} />
      </PrivacyProvider>,
      host,
    );
    return host.querySelector("input")?.getAttribute("placeholder");
  };
  expect(draw(true)).not.toMatch(/\d/u);
  expect(draw(false)).toBe("1˙234,56");
});

it("says what empty means only while the field is empty", async () => {
  render(<Screen />, host);
  expect(host.querySelector(".amount-empty-note")?.textContent).toBe("Left empty counts as 0,00.");
  await userEvent.click(input());
  await userEvent.keyboard("5");
  await vi.waitFor(() => {
    expect(host.querySelector(".amount-empty-note")).toBeNull();
  });
});

it("shows the amount as it was read once the person leaves it, and leaves alone what it cannot read", async () => {
  render(<Screen />, host);
  await userEvent.type(input(), "1500");
  // Never under the person's hands.
  expect(input().value).toBe("1500");
  await userEvent.tab();
  await expect.poll(() => input().value).toBe("1˙500,00");
  await userEvent.clear(input());
  // Three decimals cannot be an amount, so they stay as typed rather than being cut or taken for thousands.
  await userEvent.type(input(), "1.500");
  await userEvent.tab();
  expect(input().value).toBe("1.500");
  await userEvent.clear(input());
  await userEvent.type(input(), "1.5");
  await userEvent.tab();
  await expect.poll(() => input().value).toBe("1,50");
  await userEvent.clear(input());
  await userEvent.tab();
  expect(input().value).toBe("");
});

it("reads what the box holds, even when it was left before that was drawn", async () => {
  render(<Screen start="5" />, host);
  const box = input();
  box.focus();
  box.value = "52";
  box.dispatchEvent(new Event("input", { bubbles: true }));
  box.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  box.dispatchEvent(new FocusEvent("blur"));
  await expect.poll(() => input().value).toBe("52,00");
});

it("is plain again when the person comes back, so one key corrects a figure with a digit too many", async () => {
  render(<Screen />, host);
  await userEvent.type(input(), "3000");
  await userEvent.tab();
  await expect.poll(() => input().value).toBe("3˙000,00");
  await userEvent.click(input(), { position: { x: input().clientWidth - 4, y: input().clientHeight / 2 } });
  await expect.poll(() => input().value).toBe("3000");
  await userEvent.keyboard("{Backspace}");
  await expect.poll(() => input().value).toBe("300");
  expect(host.querySelector("#synthetic-error")).toBeNull();
  await userEvent.tab();
  await expect.poll(() => input().value).toBe("300,00");
});

it("keeps cents, and a figure that was selected whole stays selected", async () => {
  render(<Screen start="1˙234˙567,50" />, host);
  // As Tab does. Safari does not lead Tab to a box in a test page.
  input().select();
  input().focus();
  await expect.poll(() => input().value).toBe("1234567,50");
  expect([input().selectionStart, input().selectionEnd]).toEqual([0, 10]);
  await userEvent.keyboard("7");
  await expect.poll(() => input().value).toBe("7");
});

it("changes no answer when the person only comes and goes", async () => {
  const onInput = vi.fn();
  render(
    <PrivacyProvider hidden={false}>
      <AmountField id="visited" label="Synthetic value" value="3˙000,00" onInput={onInput} />
    </PrivacyProvider>,
    host,
  );
  await userEvent.click(input());
  await expect.poll(() => input().value).toBe("3000");
  await userEvent.tab();
  await expect.poll(() => input().value).toBe("3˙000,00");
  expect(onInput).not.toHaveBeenCalled();
});
