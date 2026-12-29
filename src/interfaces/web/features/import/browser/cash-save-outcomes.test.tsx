// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { CheckResult, RecordResult } from "../../../../../applications/import/import-model";
import { date } from "../../../../../../tests/fixtures/ledger-builders";
import {
  CHECK_RESULTS,
  OTHER_WORKBOOK,
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  foundNowhere,
  oneMonth,
  statementOf,
  statusesOf,
} from "../../../../../../tests/fixtures/saves/outcomes";
import { offers, press, settle, saveNothingMoved } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { CashQuestions } from "../cash-questions";

// What the single-statement screen allows after each outcome of a save and of a check. Pinned before the shared rule
// for an uncertain save took over, and unchanged after it.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const RECORD = "Yes, save it";
const BACK = "No, go back";
const CHECK = "Check what happened";

async function saveWith(
  result: () => RecordResult | Promise<RecordResult>,
  check?: Parameters<typeof answeringSave>[1],
) {
  const { save, asked } = answeringSave(result, check);
  const seen = { locks: [] as boolean[], recorded: 0 };
  const onSaveLock = (locked: boolean): void => {
    seen.locks.push(locked);
  };
  const connect = (workbookId: string): void => {
    render(
      <PrivacyProvider hidden={false}>
        <CashQuestions
          statement={{ ...statementOf(1100), total: null, categories: [], adjustments: [] }}
          date={date("2026-02-28")}
          ledger={LEDGER}
          createRevision={() => "synthetic-preview"}
          onRecord={() => {
            seen.recorded += 1;
          }}
          save={save}
          workbookId={workbookId}
          onSaveLock={onSaveLock}
        />
      </PrivacyProvider>,
      host,
    );
  };
  connect(WORKBOOK);
  await settle();
  await saveNothingMoved(host);
  return { asked, seen, connect, now: () => ({ locked: seen.locks.at(-1), offers: offers(host) }) };
}
const LEDGER = oneMonth();

const FREE = { locked: false, offers: [RECORD, BACK] };
const HELD = { locked: true, offers: [CHECK] };
const AFTER_SAVE: Readonly<Record<Exclude<RecordResult["status"], "recorded">, unknown>> = {
  "saved-not-reloaded": HELD,
  unknown: HELD,
  "not-saved": FREE,
  rejected: FREE,
  damaged: FREE,
  // Nothing was saved, but the review is out of date, so it cannot be recorded again as it stands.
  stale: { locked: false, offers: [BACK] },
};

describe("after a save", () => {
  it.each(statusesOf(AFTER_SAVE))("%s", async (status) => {
    const { now, asked } = await saveWith(() => RECORD_RESULTS[status]);
    await expect.poll(now).toEqual(AFTER_SAVE[status]);
    expect(asked.writes).toHaveLength(1);
  });
  it("recorded hands the ledger on", async () => {
    expect((await saveWith(() => RECORD_RESULTS.recorded)).seen.recorded).toBe(1);
  });
  it("a save that throws is held like an unknown one", async () => {
    const { now } = await saveWith(() => Promise.reject(new Error("synthetic")));
    await expect.poll(now).toEqual(HELD);
  });
});

const AFTER_CHECK: Readonly<Record<Exclude<CheckResult["status"], "recorded">, unknown>> = {
  "saved-not-reloaded": HELD,
  "cannot-tell": HELD,
  "not-recorded": FREE,
};

describe("after checking an unknown save", () => {
  it.each(statusesOf(AFTER_CHECK))("%s", async (status) => {
    const { now, asked } = await saveWith(
      () => RECORD_RESULTS.unknown,
      () => CHECK_RESULTS[status],
    );
    await press(host, CHECK);
    await expect.poll(now).toEqual(AFTER_CHECK[status]);
    expect(asked.checks).toEqual(asked.writes);
  });
  it("recorded hands the ledger on without a second write", async () => {
    const { seen, asked } = await saveWith(
      () => RECORD_RESULTS.unknown,
      () => CHECK_RESULTS.recorded,
    );
    await press(host, CHECK);
    expect(seen.recorded).toBe(1);
    expect(asked.writes).toHaveLength(1);
  });
  it("asks about the workbook it was sent to after another is connected, and is answered once it is back", async () => {
    let connected = WORKBOOK;
    const { now, asked, connect } = await saveWith(
      () => RECORD_RESULTS.unknown,
      foundNowhere(() => connected),
    );
    connected = OTHER_WORKBOOK;
    connect(connected);
    await press(host, CHECK);
    await expect.poll(now).toEqual(HELD);
    expect(host.textContent).not.toContain("was not saved");
    connected = WORKBOOK;
    connect(connected);
    await press(host, CHECK);
    await expect.poll(now).toEqual(FREE);
    expect(asked.workbooks).toEqual([WORKBOOK, WORKBOOK]);
    expect(asked.writes).toHaveLength(1);
  });
});
