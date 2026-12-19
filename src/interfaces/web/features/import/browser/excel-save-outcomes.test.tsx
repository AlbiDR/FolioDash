// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { ExcelHistoryReview } from "../../../../../applications/import/excel-history";
import type { CheckResult, RecordResult } from "../../../../../applications/import/import-model";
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
import { choose, offers, press, pressTwice, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { ExcelHistoryView } from "../excel-history-view";

// What the several-statements import allows after each outcome of a save and of a check. Pinned before the shared rule
// for an uncertain save took over, and unchanged after it.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const LEDGER = oneMonth();
const reviewOf = (...dates: readonly string[]): ExcelHistoryReview => ({
  entries: dates.map((day) => ({
    id: `synthetic-entry-${day}`,
    fileName: "synthetic.xlsx",
    date: day,
    selected: true,
    sheet: {
      name: "Synthetic sheet",
      raw: { rows: [], date1904: false },
      outcome: { ok: true, statement: { ...statementOf(1100), total: null, categories: [], adjustments: [] } },
    },
  })),
  problems: [],
  notices: [],
});
const REVIEW = reviewOf("2026-02-28");

const CHECK = "Check what happened";
const RESUME = "Resume remaining statements";
const LEAVE = "Return to statement selection (reset answers)";

async function saveWith(
  result: () => RecordResult | Promise<RecordResult>,
  check?: Parameters<typeof answeringSave>[1],
  review = REVIEW,
  onRecord: () => void = () => undefined,
  confirm: typeof press = press,
) {
  const { save, asked } = answeringSave(result, check);
  const locks: boolean[] = [];
  const onLock = (locked: boolean): void => {
    locks.push(locked);
  };
  const connect = (workbookId: string): void => {
    render(
      <PrivacyProvider hidden={false}>
        <ExcelHistoryView
          review={review}
          ledger={LEDGER}
          save={save}
          workbookId={workbookId}
          onRecord={onRecord}
          onLock={onLock}
        />
      </PrivacyProvider>,
      host,
    );
  };
  connect(WORKBOOK);
  await settle();
  await press(host, "Review selected statements in date order");
  for (let reviewed = 0; reviewed < review.entries.length; reviewed += 1) {
    await choose(host, "No money moved");
    await press(host, "Keep these answers and continue");
  }
  await confirm(host, `Confirm and save ${String(review.entries.length)} statements`);
  return { asked, connect, now: () => ({ locked: locks.at(-1), offers: offers(host) }) };
}

const HELD = { locked: true, offers: [CHECK] };
const RESUMABLE = { locked: true, offers: [RESUME, LEAVE] };
const LEAVE_ONLY = { locked: true, offers: [LEAVE] };
const DONE = { locked: false, offers: ["Import more statements"] };

const AFTER_SAVE: Readonly<Record<RecordResult["status"], unknown>> = {
  recorded: DONE,
  "saved-not-reloaded": HELD,
  unknown: HELD,
  "not-saved": RESUMABLE,
  stale: LEAVE_ONLY,
  rejected: LEAVE_ONLY,
  damaged: LEAVE_ONLY,
};

describe("after a save", () => {
  it.each(statusesOf(AFTER_SAVE))("%s", async (status) => {
    const { now, asked } = await saveWith(() => RECORD_RESULTS[status]);
    await expect.poll(now).toEqual(AFTER_SAVE[status]);
    expect(asked.writes).toHaveLength(1);
  });
  it("two presses in one turn send once", async () => {
    const { asked, now } = await saveWith(() => RECORD_RESULTS.recorded, undefined, REVIEW, undefined, pressTwice);
    await expect.poll(now).toEqual(DONE);
    expect(asked.writes).toHaveLength(1);
  });
  it("a save that throws is held like an unknown one", async () => {
    const { now } = await saveWith(() => Promise.reject(new Error("synthetic")));
    await expect.poll(now).toEqual(HELD);
  });
});

const AFTER_CHECK: Readonly<Record<CheckResult["status"], unknown>> = {
  recorded: DONE,
  "saved-not-reloaded": HELD,
  "cannot-tell": HELD,
  "not-recorded": RESUMABLE,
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
    await expect.poll(now).toEqual(RESUMABLE);
    expect(asked.workbooks).toEqual([WORKBOOK, WORKBOOK]);
    expect(asked.writes).toHaveLength(1);
  });
});

describe("an error outside a save, once the answers are in", () => {
  const TWO = reviewOf("2026-02-28", "2026-03-31");
  const FIRST_SAVED = { status: "recorded", ledger: LEDGER } as const;
  const refuses = (): void => {
    throw new Error("The app could not take the ledger in.");
  };
  /** Both statements sent, the first one saved and the second one answered with `second`. */
  async function stopAt(second: RecordResult, check?: Parameters<typeof answeringSave>[1]) {
    const results: RecordResult[] = [FIRST_SAVED, second];
    const screen = await saveWith(() => results.shift() ?? RECORD_RESULTS.unknown, check, TWO, refuses);
    expect(screen.asked.writes).toHaveLength(2);
    return screen;
  }

  it("is done, and lets go, when every statement was saved", async () => {
    const { now } = await stopAt(FIRST_SAVED);
    await expect.poll(now).toEqual(DONE);
    expect(host.textContent).toContain("2 saved and checked.");
  });
  it("can be resumed when the last answer says nothing was saved", async () => {
    const { now } = await stopAt(RECORD_RESULTS["not-saved"]);
    await expect.poll(now).toEqual(RESUMABLE);
    expect(host.textContent).toContain("Paused after 1 statement was saved");
  });
  it("must be checked first when the last answer was lost, and the check asks about that statement", async () => {
    const { now, asked } = await stopAt(RECORD_RESULTS.unknown);
    await expect.poll(now).toEqual(HELD);
    expect(host.textContent).toContain("Paused after 1 statement was saved");
    await press(host, CHECK);
    expect(asked.checks).toEqual([asked.writes[1]]);
    expect(asked.workbooks).toEqual([WORKBOOK]);
    await expect.poll(now).toEqual(HELD);
  });
});
