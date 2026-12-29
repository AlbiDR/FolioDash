import "preact/compat";
import { render } from "preact";
import { afterEach, beforeAll, expect, it } from "vitest";
import { EXPENSE_LABELS, EXPENSE_REQUIRED_INDICES } from "../../../../../core/expenses/work-expenses";
import { AmountField } from "../../../presentation/amount-field";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { COMMUTE_WORDS, commuteWords } from "../expense-format";
import "../../../shared/tokens.css";
import "../../../app/styles/forms-and-buttons.css";
import "../styles/record-a-day.css";
import "../styles/save-panel.css";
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
                label={commuteWords(index) ?? EXPENSE_LABELS[index]}
                labelBeside={COMMUTE_WORDS}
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

it("draws the three daily boxes 64px high at every width, because their labels shorten and never wrap", () => {
  for (let width = 240; width <= 700; width += 10) expect(heights(width), `${String(width)}px`).toEqual([64, 64, 64]);
});

it("shortens both commutes at one width, and cuts neither on the smallest phone", () => {
  const shown = (): (string | undefined)[] =>
    [...host.querySelectorAll<HTMLElement>("label > .length-stages")]
      .filter((stages) => stages.textContent.includes("commute"))
      .map((stages) => {
        const line = stages.getBoundingClientRect();
        const full = stages.querySelector<HTMLElement>(":scope > .length-stages-words");
        const short = stages.querySelector<HTMLElement>(":scope > .length-stages-shorter .length-stages-last");
        if ((full?.getBoundingClientRect().top ?? 0) < line.bottom - 1) return "full";
        return (short?.scrollWidth ?? 0) <= (short?.clientWidth ?? 0) ? "short" : "cut";
      });
  heights(700);
  expect(shown()).toEqual(["full", "full"]);
  heights(256);
  expect(shown()).toEqual(["short", "short"]);
});

it("makes only the box with the error taller", () => {
  const [first, second, third] = heights(330);
  const [one, two, three] = heights(330, "Use a non-negative amount, for example 12,50.");
  expect([one, three]).toEqual([first, third]);
  expect(two).toBeGreaterThan(second ?? 0);
});
