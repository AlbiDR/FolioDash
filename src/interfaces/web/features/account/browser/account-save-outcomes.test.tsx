// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { CheckResult, RecordResult } from "../../../../../applications/import/import-model";
import type { RestoreOutcome, SessionState } from "../../../../../applications/session/session-model";
import {
  CHECK_RESULTS,
  OTHER_WORKBOOK,
  RECORD_RESULTS,
  RESTORE_OUTCOMES,
  WORKBOOK,
  answeringSave,
  foundNowhere,
  oneMonth,
  statusesOf,
} from "../../../../../../tests/fixtures/saves/outcomes";
import { choose, offers, openRows, press, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { AccountView } from "../account-view";

// What Your data allows after each outcome of restoring the previous history, of checking it, and of restoring the
// sheet from this device. Pinned before the shared rule for an uncertain save took over. Since `ConsentAction`, a tick is spent by every attempt.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const STATE: SessionState = {
  mode: "online",
  connection: "connected",
  ledger: oneMonth(),
  workbook: { id: "synthetic-workbook", url: "https://example.test/synthetic" },
  syncedAt: 1_700_000_000_000,
  sheet: "ok",
  trailingRows: 0,
  recoveryTarget: "synthetic-0",
};

const UNDO = "Restore previous history";
const CHECK = "Check what happened";
const RESTORE = "Restore from this device";

const unused = () => Promise.reject(new Error("The test did not expect this action."));

async function open(
  state: SessionState,
  revisionSave: ReturnType<typeof answeringSave>["save"],
  restore: () => Promise<RestoreOutcome> = unused,
): Promise<void> {
  render(
    <AccountView
      state={state}
      now={1_700_000_000_000}
      clientConfigured
      revisionSave={revisionSave}
      actions={{
        connect: unused,
        refresh: unused,
        reconnect: unused,
        restore,
        verify: unused,
        tidy: unused,
        forget: () => undefined,
        checkBackups: () => Promise.resolve(),
        chooseBackups: () => Promise.resolve(true),
        backUp: () => Promise.resolve({ status: "superseded" }),
        restoreBackup: () => Promise.resolve({ status: "superseded" }),
        checkFolder: () => Promise.resolve(),
        placeInFolder: () => Promise.resolve({ status: "superseded" as const }),
        setClientId: () => false,
      }}
    />,
    host,
  );
  await settle();
  openRows(host);
}

/** Every other action that reads or writes the sheet waits while a history change is uncertain. */
const OTHERS = ["Sync now", "Check my history", "Organize your data"];
const now = () => ({
  undo: offers(host).includes(UNDO),
  check: offers(host).includes(CHECK),
  others: offers(host).filter((label) => OTHERS.includes(label)).length,
});

const HELD = { undo: false, check: true, others: 0 };
/** Nothing is held, and the tick is spent: restoring again takes a new one. */
const FREE = { undo: false, check: false, others: OTHERS.length };

describe("restoring the previous history", () => {
  async function undoWith(result: () => RecordResult | Promise<RecordResult>, check?: () => CheckResult) {
    const { save, asked } = answeringSave(result, check);
    await open(STATE, save);
    await choose(host, "I understand that this replaces");
    await press(host, UNDO);
    return asked;
  }
  const AFTER_UNDO: Readonly<Record<RecordResult["status"], unknown>> = {
    recorded: FREE,
    "saved-not-reloaded": HELD,
    unknown: HELD,
    "not-saved": FREE,
    stale: FREE,
    rejected: FREE,
    damaged: FREE,
  };
  it.each(statusesOf(AFTER_UNDO))("%s", async (status) => {
    const asked = await undoWith(() => RECORD_RESULTS[status]);
    await expect.poll(now).toEqual(AFTER_UNDO[status]);
    expect(asked.writes).toHaveLength(1);
  });
  it.each(["not-saved", "stale", "rejected", "damaged"] as const)(
    "%s: the old tick does not approve restoring another version",
    async (status) => {
      const { save, asked } = answeringSave(() => RECORD_RESULTS[status]);
      const ticked = (): boolean => host.querySelector<HTMLInputElement>("label.check input")?.checked === true;
      await open(STATE, save);
      await choose(host, "I understand that this replaces");
      await press(host, UNDO);
      await expect.poll(now).toEqual(FREE);
      await open({ ...STATE, ledger: { ...STATE.ledger, revision: "synthetic-newer" }, recoveryTarget: "other" }, save);
      expect(ticked()).toBe(false);
      expect(offers(host)).not.toContain(UNDO);
      await choose(host, "I understand that this replaces");
      await press(host, UNDO);
      await expect.poll(() => asked.writes.length).toBe(2);
    },
  );
  it("a tick lapses when the history changes before the restore is pressed", async () => {
    const { save, asked } = answeringSave(() => RECORD_RESULTS.recorded);
    await open(STATE, save);
    await choose(host, "I understand that this replaces");
    expect(offers(host)).toContain(UNDO);
    await open({ ...STATE, ledger: { ...STATE.ledger, revision: "synthetic-newer" } }, save);
    expect(offers(host)).not.toContain(UNDO);
    await open(STATE, save);
    expect(offers(host)).not.toContain(UNDO);
    expect(asked.writes).toHaveLength(0);
  });
  it("a restore that throws is held like an unknown one", async () => {
    await undoWith(() => Promise.reject(new Error("synthetic")));
    await expect.poll(now).toEqual(HELD);
  });
  const AFTER_CHECK: Readonly<Record<CheckResult["status"], unknown>> = {
    recorded: FREE,
    "saved-not-reloaded": HELD,
    "cannot-tell": HELD,
    "not-recorded": FREE,
  };
  it.each(statusesOf(AFTER_CHECK))("then a check: %s", async (status) => {
    const asked = await undoWith(
      () => RECORD_RESULTS.unknown,
      () => CHECK_RESULTS[status],
    );
    await press(host, CHECK);
    await expect.poll(now).toEqual(AFTER_CHECK[status]);
    expect(asked.checks).toEqual(asked.writes);
  });
  it("holds nothing of another workbook, and still asks about the first once it is back", async () => {
    const other = { ...STATE, workbook: { id: OTHER_WORKBOOK, url: "https://example.test/another" } };
    let connected = WORKBOOK;
    const { save, asked } = answeringSave(
      () => RECORD_RESULTS.unknown,
      foundNowhere(() => connected),
    );
    await open(STATE, save);
    await choose(host, "I understand that this replaces");
    await press(host, UNDO);
    connected = OTHER_WORKBOOK;
    await open(other, save);
    await expect.poll(now).toEqual(FREE);
    connected = WORKBOOK;
    await open(STATE, save);
    await expect.poll(now).toEqual(HELD);
    await press(host, CHECK);
    await expect.poll(now).toEqual(FREE);
    expect(asked.workbooks).toEqual([WORKBOOK]);
    expect(asked.writes).toHaveLength(1);
  });
  it("tells what a check found even when the session lets go of the waiting change first", async () => {
    const waiting = { ...STATE, pendingRevision: "synthetic-earlier-command" };
    const { save, asked } = answeringSave(
      () => RECORD_RESULTS.unknown,
      async () => {
        await open({ ...STATE, pendingRevision: null }, save);
        return CHECK_RESULTS["not-recorded"];
      },
    );
    await open(waiting, save);
    await press(host, CHECK);
    await expect.poll(() => host.textContent).toContain("Your spreadsheet shows this was not restored.");
    expect(asked.checks).toEqual(["synthetic-earlier-command"]);
    expect(asked.workbooks).toEqual([WORKBOOK]);
  });
});

describe("restoring the sheet from this device", () => {
  // The screen holds nothing after any outcome: the write is repeatable under one command id, and the tick goes away.
  it.each(statusesOf(RESTORE_OUTCOMES))("%s", async (status) => {
    let writes = 0;
    await open({ ...STATE, sheet: "missing" }, answeringSave(() => RECORD_RESULTS.unknown).save, () => {
      writes += 1;
      return Promise.resolve(RESTORE_OUTCOMES[status]);
    });
    expect(offers(host)).not.toContain(RESTORE);
    await press(host, "See how to restore it");
    expect(offers(host)).not.toContain(RESTORE);
    await choose(host, "Yes, restore my Google Sheet");
    await press(host, RESTORE);
    expect(writes).toBe(1);
    expect(offers(host)).not.toContain(RESTORE);
    await choose(host, "Yes, restore my Google Sheet");
    expect(offers(host)).toContain(RESTORE);
  });
});
