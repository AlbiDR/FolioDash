// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";
import {
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  oneMonth,
  reviewedFile,
} from "../../../../../../tests/fixtures/saves/outcomes";
import { chooseFile, offers, press, settle, type } from "../../../../../../tests/fixtures/saves/screen";
// In the app's order (app/main.tsx): two rules of one strength are settled by which comes last.
import "../../../shared/tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/forms-and-buttons.css";
import { AmountField } from "../../../presentation/amount-field";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { ImportView } from "../import-view";
import { NamedCard } from "../steps/named-card";
import "../styles/fund-cards.css";
import { buildManualSheet } from "../../../../../adapters/fideuram/fideuram-manual-sheet";

// What stands side by side stays on one line, however long a name or a label is, and a name stays inside its card.
const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
beforeEach(async () => {
  await page.viewport(1000, 900);
});
afterEach(() => {
  render(null, host);
  host.replaceChildren();
  host.removeAttribute("style");
});

const boxes = (selector: string): DOMRect[] =>
  [...host.querySelectorAll(selector)].map((element) => element.getBoundingClientRect());

it("keeps a fund's name inside its card, and the fields of the cards beside it on one line", async () => {
  render(
    <PrivacyProvider hidden={false}>
      <div class="manual-funds">
        {["Gold", "A synthetic fund with a name so long that it can never stand on one line of its card"].map(
          (name) => (
            <NamedCard key={name} class="manual-fund" name={name}>
              <AmountField id={name.slice(0, 4)} label="Current value" value="" onInput={() => undefined} />
            </NamedCard>
          ),
        )}
      </div>
    </PrivacyProvider>,
    host,
  );
  await settle();
  const [cards, inputs] = [boxes(".named-card"), boxes("input")];
  expect(cards[0]?.top).toBeCloseTo(cards[1]?.top ?? 0, 0);
  const words = [...host.querySelectorAll(".named-card-name")].map((name) => {
    const range = document.createRange();
    range.selectNodeContents(name);
    return range.getBoundingClientRect();
  });
  for (const [index, card] of cards.entries()) expect((words[index]?.top ?? 0) - card.top).toBeGreaterThan(8);
  expect(words[1]?.height).toBeGreaterThan((words[0]?.height ?? 0) * 1.5);
  expect(inputs[0]?.top).toBeCloseTo(inputs[1]?.top ?? 0, 0);
});

it("keeps the two amounts of a fund on one line when only one label wraps, empty or typed", async () => {
  // The labels are short, so the second is held narrow: larger text or another language would wrap it the same way.
  host.style.width = "550px";
  render(
    <PrivacyProvider hidden={false}>
      <ImportView
        prepare={() => Promise.resolve(reviewedFile())}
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
  await chooseFile(host, "#statement-file", "synthetic", "synthetic.xlsx");
  await expect.poll(() => offers(host)).toContain("Yes, I bought or sold");
  await press(host, "Yes, I bought or sold");
  await expect.poll(() => boxes(".cash-movement-fields input").length).toBe(2);
  const pair = host.querySelector<HTMLElement>(".cash-movement-fields");
  if (pair === null) throw new Error("The two amounts are missing.");
  pair.style.width = "480px";
  const second = pair.querySelectorAll<HTMLElement>("label")[1];
  if (second === undefined) throw new Error("The second label is missing.");
  second.style.width = "4rem";
  const level = (): void => {
    const [added, received] = boxes(".cash-movement-fields input");
    expect(added?.left).toBeLessThan(received?.left ?? 0);
    expect(added?.top).toBeCloseTo(received?.top ?? 0, 0);
  };
  const lines = [...pair.querySelectorAll("label")].map((label) => {
    const range = document.createRange();
    range.selectNodeContents(label);
    return range.getBoundingClientRect().height;
  });
  expect(lines[1]).toBeGreaterThan((lines[0] ?? 0) * 1.5);
  level();
  await type(host, ".cash-movement-fields .field:first-child input", "10");
  level();
});

it("ends each fund's card where its question ends, beside a taller one", async () => {
  const card = (rows: number) => (
    <div class="fund-question">
      <div class="fund-card-top">Synthetic</div>
      <fieldset class="fund-question-body">
        <div style={{ height: `${String(rows * 100)}px` }} />
      </fieldset>
    </div>
  );
  render(
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
      {card(1)}
      {card(3)}
    </div>,
    host,
  );
  await settle();
  const [short, tall] = boxes(".fund-question-body");
  expect(short?.top).toBeCloseTo(tall?.top ?? 0, 0);
  expect((tall?.height ?? 0) - (short?.height ?? 0)).toBeCloseTo(200, 0);
});
