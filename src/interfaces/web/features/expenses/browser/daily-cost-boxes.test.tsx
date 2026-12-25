import "preact/compat";
import { render } from "preact";
import { afterEach, beforeAll, expect, it } from "vitest";
import { EXPENSE_LABELS, EXPENSE_REQUIRED_INDICES } from "../../../../../core/expenses/work-expenses";
import { AmountField } from "../../../presentation/amount-field";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import "../../../shared/tokens.css";
import "../../../app/styles/forms-and-buttons.css";
import "../styles/record-a-day.css";
import "../styles/responsive-and-hover.css";

const host = document.createElement("div");
host.style.fontFamily = "var(--font-body)";
document.body.append(host);
// Where a label wraps depends on the font, so nothing is measured in the fallback.
beforeAll(async () => {
  await document.fonts.load("400 16px Inter");
});
afterEach(() => {
  render(null, host);
});

/** The heights of the three daily boxes in a row this wide, the second with an error when asked. */
function heights(width: number, error?: string): number[] {
  host.style.width = `${String(width)}px`;
  render(
    <PrivacyProvider hidden={false}>
      <div class="expenses-dashboard">
        <div class="expense-entry" style={{ container: "expense-editor / inline-size", padding: 0 }}>
          <div class="expense-fields expense-required-fields">
            {EXPENSE_REQUIRED_INDICES.map((index) => (
              <AmountField
                key={index}
                id={`cost-${String(index)}`}
                class="expense-field"
                label={EXPENSE_LABELS[index]}
                currency="sign"
                value=""
                error={index === EXPENSE_REQUIRED_INDICES[1] ? error : undefined}
                onInput={() => undefined}
              />
            ))}
          </div>
        </div>
      </div>
    </PrivacyProvider>,
    host,
  );
  return [...host.querySelectorAll(".expense-field")].map((box) => Math.round(box.getBoundingClientRect().height));
}

it("draws the three daily boxes at one height, whether or not a label wraps", () => {
  for (let width = 240; width <= 700; width += 10) {
    const measured = heights(width);
    expect(new Set(measured).size, `${String(width)}px: ${measured.join(", ")}`).toBe(1);
  }
});

it("draws a box 64px high, and 76px where the labels take two lines", () => {
  expect(heights(700)).toEqual([64, 64, 64]);
  expect(heights(330)).toEqual([76, 76, 76]);
});

it("makes only the box with the error taller", () => {
  const [first, second, third] = heights(330);
  const [one, two, three] = heights(330, "Use a non-negative amount, for example 12,50.");
  expect([one, three]).toEqual([first, third]);
  expect(two).toBeGreaterThan(second ?? 0);
});
