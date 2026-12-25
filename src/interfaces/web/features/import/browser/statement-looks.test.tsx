// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import {
  ISIN,
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  oneMonth,
} from "../../../../../../tests/fixtures/saves/outcomes";
import { press, settle, type } from "../../../../../../tests/fixtures/saves/screen";
// In the app's order (app/main.tsx): two rules of one strength are settled by which comes last.
import "../../../shared/tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/page-chrome.css";
import "../../../app/styles/forms-and-buttons.css";
import "../../../app/styles/review-and-your-data.css";
import "../../../app/styles/content-and-notices.css";
import "../../../app/styles/controls-compact.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { ImportView } from "../import-view";
import { buildManualSheet } from "../../../../../adapters/fideuram/fideuram-manual-sheet";

// Two looks that were lost without a test noticing: the ISIN under a fund's name in the money questions, and the way
// back to the Portfolio once a statement is saved.
const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

async function openQuestions(): Promise<void> {
  render(
    <PrivacyProvider hidden={false}>
      <ImportView
        prepare={() => Promise.resolve({ status: "unreadable-file", message: "Synthetic." })}
        buildSheet={buildManualSheet}
        ledger={oneMonth()}
        createRevision={() => "synthetic-preview"}
        onRecord={() => undefined}
        save={answeringSave(() => RECORD_RESULTS.recorded).save}
        workbookId={WORKBOOK}
      />
    </PrivacyProvider>,
    host,
  );
  await settle();
  await press(host, "Enter values");
  await type(host, ".manual-fund input[inputmode=decimal]", "1100,00");
  await press(host, "Continue");
}

function found(selector: string): HTMLElement {
  const element = host.querySelector<HTMLElement>(selector);
  if (element === null) throw new Error(`Nothing at ${selector}`);
  return element;
}

/** Where the words themselves start, whatever box holds them. */
function wordsStart(element: HTMLElement): number {
  const range = document.createRange();
  range.selectNodeContents(element);
  return range.getBoundingClientRect().left;
}

it("keeps the ISIN small and muted, under the start of the fund's name", async () => {
  await openQuestions();
  await press(host, "Yes, money went in or out");
  const isin = found(".fund-card-meta");
  const name = found(".fund-card-name");
  expect(isin.textContent).toBe(ISIN);
  const [quiet, loud] = [getComputedStyle(isin), getComputedStyle(name)];
  expect(Number.parseFloat(quiet.fontSize)).toBeLessThan(Number.parseFloat(loud.fontSize));
  expect(quiet.color).not.toBe(loud.color);
  expect(Math.abs(wordsStart(isin) - wordsStart(name))).toBeLessThan(1.5);
});

it("shows Back to Portfolio after a save as the ordinary button, and keeps it a link", async () => {
  await openQuestions();
  await press(host, "No money moved, save");
  await expect.poll(() => host.querySelector(".import-saved-actions")).not.toBeNull();
  const back = found(".import-saved-actions > a");
  expect(back.textContent).toBe("Back to Portfolio");
  expect(back.getAttribute("href")).toBe("#overview");
  // It stands beside a primary button, so it is held to an ordinary secondary button that stands beside one too.
  const pair = host.appendChild(document.createElement("div"));
  const plain = pair.appendChild(document.createElement("button"));
  plain.className = "secondary";
  pair.appendChild(document.createElement("button")).className = "primary";
  const look = (element: Element) => {
    const { color, backgroundColor, borderTopLeftRadius, fontSize, fontWeight, paddingLeft, textDecorationLine } =
      getComputedStyle(element);
    return { color, backgroundColor, borderTopLeftRadius, fontSize, fontWeight, paddingLeft, textDecorationLine };
  };
  expect(look(back)).toEqual(look(plain));
  expect(look(back).textDecorationLine).toBe("none");
  const another = found(".import-saved-actions > button");
  expect(back.getBoundingClientRect().height).toBeCloseTo(another.getBoundingClientRect().height, 0);
});
