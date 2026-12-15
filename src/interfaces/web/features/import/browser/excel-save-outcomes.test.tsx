import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { ExcelHistoryReview } from "../../../../../applications/import/excel-history";
import type { CheckResult, RecordResult } from "../../../../../applications/import/import-model";
import {
  CHECK_RESULTS,
  RECORD_RESULTS,
  answeringSave,
  oneMonth,
  statementOf,
  statusesOf,
} from "../../../../../../tests/fixtures/saves/outcomes";
import { choose, offers, press, settle } from "../../../../../../tests/fixtures/saves/screen";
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
const REVIEW: ExcelHistoryReview = {
  entries: [
    {
      id: "synthetic-entry",
      fileName: "synthetic.xlsx",
      date: "2026-02-28",
      selected: true,
      sheet: {
        name: "Synthetic sheet",
        raw: { rows: [], date1904: false },
        outcome: { ok: true, statement: { ...statementOf(1100), total: null, categories: [], adjustments: [] } },
      },
    },
  ],
  problems: [],
  notices: [],
};

const CHECK = "Check what happened";
const RESUME = "Resume remaining statements";
const LEAVE = "Return to statement selection (reset answers)";

async function saveWith(result: () => RecordResult | Promise<RecordResult>, check?: () => CheckResult) {
  const { save, asked } = answeringSave(result, check);
  const locks: boolean[] = [];
  render(
    <PrivacyProvider hidden={false}>
      <ExcelHistoryView
        review={REVIEW}
        ledger={LEDGER}
        save={save}
        onRecord={() => undefined}
        onLock={(locked) => {
          locks.push(locked);
        }}
      />
    </PrivacyProvider>,
    host,
  );
  await settle();
  await press(host, "Review selected statements in date order");
  await choose(host, "No money moved");
  await press(host, "Keep these answers and continue");
  await press(host, "Confirm and save 1 statements");
  return { asked, now: () => ({ locked: locks.at(-1), offers: offers(host) }) };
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
});
