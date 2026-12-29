import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { date } from "../../../../../../tests/fixtures/ledger-builders";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { ExpensesView } from "../expenses-view";
// In the app's order (app/main.tsx): two rules of one strength are settled by which comes last.
import "../../../shared/tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/forms-and-buttons.css";
import "../styles/record-a-day.css";
import "../styles/save-panel.css";
import "../styles/responsive-and-hover.css";

// A long label in the save panel once made the whole form wider than a phone, and the panel then covered the boxes.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
  document.documentElement.style.removeProperty("font-size");
});

it.each([true, false])(
  "keeps the day form inside a phone's card with large text, amounts hidden: %s",
  async (hidden) => {
    host.style.fontFamily = "var(--font-body)";
    await Promise.all(["400", "600"].map((weight) => document.fonts.load(`${weight} 16px Inter`)));
    render(
      <PrivacyProvider hidden={hidden}>
        <ExpensesView
          days={[]}
          today={date("2026-11-04")}
          mode="online"
          ready
          onSave={() => Promise.reject(new Error("Nothing is saved here."))}
          onDirtyChange={() => undefined}
        />
      </PrivacyProvider>,
      host,
    );
    const card = host.querySelector(".expense-entry") as HTMLElement;
    for (const size of [100, 125, 150, 200]) {
      document.documentElement.style.fontSize = `${String(size)}%`;
      // What the card leaves its content on phones of 320 to 430px.
      for (const phone of [320, 360, 390, 430]) {
        card.style.boxSizing = "content-box";
        card.style.width = `${String(phone - 0.64 * size)}px`;
        const style = getComputedStyle(card);
        const edge =
          card.getBoundingClientRect().right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth);
        const at = `${String(phone)}px, ${String(size)}%`;
        const parts = card.querySelectorAll<HTMLElement>(
          "button, input, .expense-field, .expense-save-dock, .expense-date",
        );
        expect(parts.length).toBeGreaterThan(10);
        for (const part of parts)
          expect(part.getBoundingClientRect().right, `${part.className || part.tagName}, ${at}`).toBeLessThanOrEqual(
            edge + 1,
          );
        for (const button of card.querySelectorAll("button"))
          expect(button.scrollWidth - button.clientWidth, `${button.textContent}, ${at}`).toBeLessThanOrEqual(1);
        if (size === 200)
          expect(getComputedStyle(card.querySelector(".expense-save-dock") as Element).position).toBe("relative");
      }
    }
  },
);
