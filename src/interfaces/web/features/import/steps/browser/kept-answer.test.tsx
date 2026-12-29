// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import type { CheckResult, RecordResult } from "../../../../../../applications/import/import-model";
import { date } from "../../../../../../../tests/fixtures/ledger-builders";
import {
  CHECK_RESULTS,
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  oneMonth,
  statementOf,
} from "../../../../../../../tests/fixtures/saves/outcomes";
import { press, saveNothingMoved, settle } from "../../../../../../../tests/fixtures/saves/screen";
import "../../../../shared/tokens.css";
import "../../../../shared/ui/motion/layers.css";
import { PrivacyProvider } from "../../../../presentation/privacy/privacy";
import { SaveOutcome } from "../../../../presentation/save-outcome";
import { CashQuestions } from "../../cash-questions";

// While a save, or a check of one, is on its way, the button that was pressed tells it: nothing comes, goes or moves.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

async function show(save: ReturnType<typeof answeringSave>["save"]): Promise<void> {
  render(
    <PrivacyProvider hidden={false}>
      <CashQuestions
        statement={{ ...statementOf(1100), total: null, categories: [], adjustments: [] }}
        date={date("2026-02-28")}
        ledger={oneMonth()}
        createRevision={() => "synthetic-preview"}
        onRecord={() => undefined}
        save={save}
        workbookId={WORKBOOK}
      />
    </PrivacyProvider>,
    host,
  );
  await settle();
}
const button = (words: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll("button")].find((each) => (each.textContent || "").trim().startsWith(words));

it("keeps the answer and the focus while it is checked, and again when the check says the same", async () => {
  const checks: ((result: CheckResult) => void)[] = [];
  const { save } = answeringSave(
    () => RECORD_RESULTS.unknown,
    () => new Promise((done) => checks.push(done)),
  );
  await show(save);
  await saveNothingMoved(host);
  await expect.poll(() => button("Check what happened")).toBeDefined();
  const ask = async (): Promise<void> => {
    const check = button("Check what happened") as HTMLButtonElement;
    const notice = check.closest(".notice");
    check.focus();
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => check.getAttribute("aria-busy")).toBe("true");
    await new Promise((done) => setTimeout(done, 400));
    expect(host.querySelectorAll(".notice")).toHaveLength(1);
    expect(host.querySelector(".notice")).toBe(notice);
    expect(notice?.closest("[inert], [data-present=false]")).toBeNull();
    checks.shift()?.(CHECK_RESULTS["cannot-tell"]);
    await expect.poll(() => check.getAttribute("aria-busy")).toBe("false");
    expect(document.activeElement).toBe(check);
    // The same words are said again: the check has ended, and nothing on the page shows it.
    await expect
      .poll(() => document.querySelector("[data-announcer=urgent]")?.textContent)
      .toContain("Synthetic unreadable");
  };
  await ask();
  await ask();
});

it("says nothing of the old answer once a check finds the save", async () => {
  const draw = (asked: Parameters<typeof SaveOutcome>[0]["outcome"], checking: boolean): void => {
    render(<SaveOutcome level={4} outcome={asked} check={{ onCheck: () => undefined, checking }} />, host);
  };
  const unknown = { answer: RECORD_RESULTS.unknown, title: "Not known yet", words: <p>Do not try again yet.</p> };
  draw(unknown, false);
  draw(unknown, true);
  await new Promise((done) => setTimeout(done, 200));
  const spoken: string[] = [];
  const region = document.querySelector("[data-announcer=urgent]") as HTMLElement;
  region.textContent = "";
  const watch = new MutationObserver(() => spoken.push(region.textContent));
  watch.observe(region, { childList: true, characterData: true, subtree: true });
  draw(null, false);
  await new Promise((done) => setTimeout(done, 400));
  watch.disconnect();
  expect(spoken.join("")).toBe("");
});

it("moves nothing on the page while a statement is saved", async () => {
  let answer: (result: RecordResult) => void = () => undefined;
  const { save } = answeringSave(() => new Promise((done) => (answer = done)));
  await show(save);
  await press(host.querySelector<HTMLElement>(".quick-decision") ?? host, "No");
  const yes = button("Yes, save it") as HTMLButtonElement;
  await new Promise((done) => setTimeout(done, 500));
  const top = yes.getBoundingClientRect().top;
  yes.click();
  await new Promise((done) => setTimeout(done, 500));
  expect(yes.getAttribute("aria-busy")).toBe("true");
  expect(yes.getBoundingClientRect().top).toBeCloseTo(top, 0);
  expect(host.textContent).toContain("Saving to your spreadsheet");
  answer(RECORD_RESULTS["not-saved"]);
  // The answer itself is never held back.
  await expect.poll(() => host.textContent).toContain("Synthetic refusal.");
});
