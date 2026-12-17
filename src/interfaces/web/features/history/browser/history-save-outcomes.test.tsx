// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { RecordResult } from "../../../../../applications/import/import-model";
import { EMPTY_LEDGER } from "../../../../../core/portfolio/ledger";
import { command, euros } from "../../../../../../tests/fixtures/ledger-builders";
import {
  CHECK_RESULTS,
  ISIN,
  OTHER_WORKBOOK,
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  foundNowhere,
  oneMonth,
  statementOf,
  statusesOf,
} from "../../../../../../tests/fixtures/saves/outcomes";
import { chooseFile, field, offers, press, pressTwice, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { HistoryView } from "../history-view";

// What the history file import allows after each outcome of a save, of attaching bank statements, and of a check.
// Pinned before the shared rule for an uncertain save took over, and unchanged after it.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const CHECK = "Check what happened";
/** One January statement carrying its bank sheet: a save into an empty ledger, an attachment into one that holds it. */
const FILE = JSON.stringify({
  kind: "foliodash-history",
  version: 1,
  statements: [
    {
      commandId: "synthetic-history-1",
      date: "2026-01-31",
      statement: statementOf(1000),
      commands: [command(ISIN, "Start", { openingNetInvested: euros(900) })],
      source: { sheetName: "Synthetic sheet", sheet: { rows: [], date1904: false } },
    },
  ],
});

async function runWith(
  kind: "save" | "attach",
  result: () => RecordResult | Promise<RecordResult>,
  check?: Parameters<typeof answeringSave>[1],
  start: typeof press = press,
) {
  const { save, asked } = answeringSave(result, check);
  const locks: boolean[] = [];
  const ledger = kind === "save" ? EMPTY_LEDGER : oneMonth();
  const onWorkflowLock = (locked: boolean): void => {
    locks.push(locked);
  };
  const connect = (workbookId: string): void => {
    render(
      <HistoryView
        ledger={ledger}
        save={save}
        workbookId={workbookId}
        onLedger={() => undefined}
        onWorkflowLock={onWorkflowLock}
      />,
      host,
    );
  };
  connect(WORKBOOK);
  await settle();
  await chooseFile(host, "#history-file", FILE);
  await expect.poll(() => offers(host)).toHaveLength(1);
  await start(
    host,
    kind === "save" ? "Save 1 new month and attach bank statements" : "Check and attach bank statements",
  );
  return {
    asked,
    connect,
    now: () => ({
      locked: locks.at(-1),
      fileOffered: !field(host, "#history-file").disabled,
      offers: offers(host),
    }),
  };
}

const HELD = { locked: true, fileOffered: false, offers: [CHECK] };
const FREE = { locked: false, fileOffered: true, offers: [] };

const AFTER_WRITE: Readonly<Record<RecordResult["status"], unknown>> = {
  recorded: FREE,
  "saved-not-reloaded": HELD,
  unknown: HELD,
  "not-saved": FREE,
  stale: FREE,
  rejected: FREE,
  damaged: FREE,
};

describe("focus, once the button that started the save is gone", () => {
  it.each(["recorded", "unknown", "not-saved"] as const)("%s: it is on the progress and its result", async (status) => {
    await runWith("save", () => RECORD_RESULTS[status]);
    const progress = field(host, ".status");
    await expect.poll(() => document.activeElement).toBe(progress);
  });
  it("leaves someone who moved elsewhere during the save where they are", async () => {
    let answer: (result: RecordResult) => void = () => undefined;
    await runWith(
      "save",
      () =>
        new Promise<RecordResult>((resolve) => {
          answer = resolve;
        }),
    );
    const elsewhere = document.createElement("button");
    document.body.append(elsewhere);
    elsewhere.focus();
    answer(RECORD_RESULTS.unknown);
    await expect.poll(() => offers(host)).toContain(CHECK);
    expect(document.activeElement).toBe(elsewhere);
    elsewhere.remove();
  });
});

describe.each(["save", "attach"] as const)("%s", (kind) => {
  it.each(statusesOf(AFTER_WRITE))("%s", async (status) => {
    const { now, asked } = await runWith(kind, () => RECORD_RESULTS[status]);
    await expect.poll(now).toEqual(AFTER_WRITE[status]);
    expect(asked.writes).toHaveLength(1);
  });
  it("a write that throws is held like an unknown one", async () => {
    const { now } = await runWith(kind, () => Promise.reject(new Error("synthetic")));
    await expect.poll(now).toEqual(HELD);
  });
  it.each(["saved-not-reloaded", "cannot-tell", "not-recorded"] as const)("then a check: %s", async (status) => {
    const { now, asked } = await runWith(
      kind,
      () => RECORD_RESULTS.unknown,
      () => CHECK_RESULTS[status],
    );
    await press(host, CHECK);
    await expect.poll(now).toEqual(status === "not-recorded" ? FREE : HELD);
    expect(asked.checks).toEqual(asked.writes);
  });
  it("then a check: recorded plans again from what the spreadsheet holds", async () => {
    const { now, asked } = await runWith(
      kind,
      () => RECORD_RESULTS.unknown,
      () => ({ status: "recorded", ledger: oneMonth() }),
    );
    await press(host, CHECK);
    await expect.poll(now).toEqual({ ...FREE, offers: ["Check and attach bank statements"] });
    expect(asked.writes).toHaveLength(1);
  });
  it("then a check after another workbook is connected still asks about the first, and is answered once it is back", async () => {
    let connected = WORKBOOK;
    const { now, asked, connect } = await runWith(
      kind,
      () => RECORD_RESULTS.unknown,
      foundNowhere(() => connected),
    );
    connected = OTHER_WORKBOOK;
    connect(connected);
    await press(host, CHECK);
    await expect.poll(now).toEqual(HELD);
    expect(host.textContent).not.toContain("not saved");
    expect(host.textContent).not.toContain("were not attached");
    connected = WORKBOOK;
    connect(connected);
    await press(host, CHECK);
    await expect.poll(now).toEqual(FREE);
    expect(asked.workbooks).toEqual([WORKBOOK, WORKBOOK]);
    expect(asked.writes).toHaveLength(1);
  });
  it("two presses in one turn send once", async () => {
    const { now, asked } = await runWith(kind, () => RECORD_RESULTS.recorded, undefined, pressTwice);
    await expect.poll(now).toEqual(FREE);
    expect(asked.writes).toHaveLength(1);
  });
});
