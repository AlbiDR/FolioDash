// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { CheckResult, RecordResult } from "../../../../../applications/import/import-model";
import {
  CHECK_RESULTS,
  ISIN,
  OTHER_WORKBOOK,
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  foundNowhere,
  oneMonth,
  statusesOf,
} from "../../../../../../tests/fixtures/saves/outcomes";
import { choose, offers, press, pressTwice, settle, type } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { BackfillEntry } from "../backfill-entry";

// What adding an earlier statement, and undoing it, allow after each outcome of a write and of a check. Pinned before
// the shared rule for an uncertain save took over, and unchanged after it.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const LEDGER = oneMonth();
const CHECK = "Check what happened";
const SAVE = "Confirm and save earlier statement";
const RESTART = "Start a new review";
const UNDO = "Restore the history from before this change";
const UNDERSTOOD = "I understand this restores the previous history";

/** Walks the review up to a saved earlier month, answering each write with the next result. */
async function saveWith(
  results: readonly (() => RecordResult | Promise<RecordResult>)[],
  check?: Parameters<typeof answeringSave>[1],
  confirm: typeof press = press,
) {
  const left = [...results];
  const { save, asked } = answeringSave(() => {
    const next = left.shift();
    if (next === undefined) throw new Error("A write was sent that the test did not expect.");
    return next();
  }, check);
  const locks: boolean[] = [];
  const connect = (workbookId: string): void => {
    render(
      <PrivacyProvider hidden={false}>
        <BackfillEntry
          ledger={LEDGER}
          workbookId={workbookId}
          save={save}
          prepare={() => Promise.resolve({ status: "unreadable-file", message: "Synthetic" })}
          onRecord={() => undefined}
          onLock={(locked) => {
            locks.push(locked);
          }}
        />
      </PrivacyProvider>,
      host,
    );
  };
  connect(WORKBOOK);
  await settle();
  await type(host, "#backfill-date", "2025-12-31");
  await type(host, "#backfill-name-1", "Synthetic earlier fund");
  await type(host, "#backfill-isin-1", ISIN);
  await type(host, "#backfill-value-1", "950,00");
  await press(host, "Review this month");
  await type(host, ".fund-question input[type=text]", "900,00");
  await press(host, "Keep these answers and continue");
  await press(host, "Review movements to first saved month");
  await choose(host, "No money moved");
  await press(host, "Keep these answers and continue");
  await confirm(host, SAVE);
  return { asked, connect, now: () => ({ locked: locks.at(-1), offers: offers(host) }) };
}

const HELD = { locked: true, offers: [CHECK] };
const REVIEW_AGAIN = { locked: false, offers: ["Back to movements", SAVE] };
const RESTARTED = { locked: false, offers: [RESTART] };
// Saved, with the way back waiting for its confirmation; and done with nothing left to press.
const DONE = { locked: false, offers: [] };

const AFTER_SAVE: Readonly<Record<RecordResult["status"], unknown>> = {
  recorded: DONE,
  "saved-not-reloaded": HELD,
  unknown: HELD,
  "not-saved": REVIEW_AGAIN,
  rejected: REVIEW_AGAIN,
  damaged: REVIEW_AGAIN,
  stale: RESTARTED,
};
const AFTER_CHECK: Readonly<Record<CheckResult["status"], unknown>> = {
  recorded: DONE,
  "saved-not-reloaded": HELD,
  "cannot-tell": HELD,
  "not-recorded": RESTARTED,
};

describe("adding an earlier statement", () => {
  it.each(statusesOf(AFTER_SAVE))("%s", async (status) => {
    const { now, asked } = await saveWith([() => RECORD_RESULTS[status]]);
    await expect.poll(now).toEqual(AFTER_SAVE[status]);
    expect(asked.writes).toHaveLength(1);
  });
  it("a save that throws is held like an unknown one", async () => {
    const { now } = await saveWith([() => Promise.reject(new Error("synthetic"))]);
    await expect.poll(now).toEqual(HELD);
  });
  it.each(statusesOf(AFTER_CHECK))("then a check: %s", async (status) => {
    const { now, asked } = await saveWith([() => RECORD_RESULTS.unknown], () => CHECK_RESULTS[status]);
    await press(host, CHECK);
    await expect.poll(now).toEqual(AFTER_CHECK[status]);
    expect(asked.checks).toEqual(asked.writes);
  });
  it("then a check after another workbook is connected still asks about the first, and is answered once it is back", async () => {
    let connected = WORKBOOK;
    const { now, asked, connect } = await saveWith(
      [() => RECORD_RESULTS.unknown],
      foundNowhere(() => connected),
    );
    connected = OTHER_WORKBOOK;
    connect(connected);
    await press(host, CHECK);
    await expect.poll(now).toEqual(HELD);
    connected = WORKBOOK;
    connect(connected);
    await press(host, CHECK);
    await expect.poll(now).toEqual(RESTARTED);
    expect(asked.workbooks).toEqual([WORKBOOK, WORKBOOK]);
    expect(asked.writes).toHaveLength(1);
  });
  it("two presses in one turn send once", async () => {
    const recorded = () => RECORD_RESULTS.recorded;
    const { now, asked } = await saveWith([recorded, recorded], undefined, pressTwice);
    await expect.poll(now).toEqual(DONE);
    expect(asked.writes).toHaveLength(1);
  });
});

/** The way back is still there, but its tick is spent: taking it again needs a new one. */
const UNDOABLE = { locked: false, offers: [] };
const AFTER_UNDO: Readonly<Record<RecordResult["status"], unknown>> = {
  recorded: DONE,
  "saved-not-reloaded": HELD,
  unknown: HELD,
  "not-saved": UNDOABLE,
  rejected: UNDOABLE,
  damaged: UNDOABLE,
  stale: UNDOABLE,
};
const AFTER_UNDO_CHECK: Readonly<Record<CheckResult["status"], unknown>> = {
  recorded: DONE,
  "saved-not-reloaded": HELD,
  "cannot-tell": HELD,
  "not-recorded": DONE,
};

describe("restoring the history from before it", () => {
  async function undoWith(
    result: () => RecordResult | Promise<RecordResult>,
    check?: Parameters<typeof answeringSave>[1],
  ) {
    const screen = await saveWith([() => RECORD_RESULTS.recorded, result], check);
    await choose(host, UNDERSTOOD);
    await press(host, UNDO);
    return screen;
  }
  it.each(statusesOf(AFTER_UNDO))("%s", async (status) => {
    const { now, asked } = await undoWith(() => RECORD_RESULTS[status]);
    await expect.poll(now).toEqual(AFTER_UNDO[status]);
    expect(asked.writes).toHaveLength(2);
    if (AFTER_UNDO[status] !== UNDOABLE) return;
    await choose(host, UNDERSTOOD);
    expect(offers(host)).toEqual([UNDO]);
  });
  it("a restore that throws is held like an unknown one", async () => {
    const { now } = await undoWith(() => Promise.reject(new Error("synthetic")));
    await expect.poll(now).toEqual(HELD);
  });
  it.each(statusesOf(AFTER_UNDO_CHECK))("then a check: %s", async (status) => {
    const { now, asked } = await undoWith(
      () => RECORD_RESULTS.unknown,
      () => CHECK_RESULTS[status],
    );
    await press(host, CHECK);
    await expect.poll(now).toEqual(AFTER_UNDO_CHECK[status]);
    expect(asked.checks).toEqual([asked.writes[1]]);
  });

  const SAVED = "Saved to your spreadsheet and checked.";
  const RESTORED = "Restored in your spreadsheet and checked.";
  it("says the history was restored only once the restore is confirmed", async () => {
    await undoWith(() => RECORD_RESULTS.recorded);
    await expect.poll(() => host.textContent).toContain(RESTORED);
    expect(host.textContent).not.toContain(SAVED);
  });
  it("then a check: recorded says the history was restored", async () => {
    await undoWith(
      () => RECORD_RESULTS.unknown,
      () => CHECK_RESULTS.recorded,
    );
    await press(host, CHECK);
    await expect.poll(() => host.textContent).toContain(RESTORED);
    expect(host.textContent).not.toContain(SAVED);
  });
  it("then a check: not-recorded keeps saying the change is saved, and offers no way back from here", async () => {
    const { now } = await undoWith(
      () => RECORD_RESULTS.unknown,
      () => CHECK_RESULTS["not-recorded"],
    );
    await press(host, CHECK);
    await expect.poll(() => host.textContent).toContain(SAVED);
    expect(host.textContent).not.toContain(RESTORED);
    expect(host.querySelector('[data-spoken="urgent"]')?.textContent).toBe(
      "Your spreadsheet shows this was not restored. You can safely try again. Open Your data to look at your history first.",
    );
    expect(host.querySelector('input[type="checkbox"]:not(.step-copy *)')).toBeNull();
    expect(now()).toEqual(DONE);
  });
});
