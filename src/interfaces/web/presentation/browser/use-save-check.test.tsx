import { render, type JSX } from "preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CheckResult, RemoteSave } from "../../../../applications/import/import-model";
import { CHECK_RESULTS, OTHER_WORKBOOK, WORKBOOK, statusesOf } from "../../../../../tests/fixtures/saves/outcomes";
import "../../shared/tokens.css";
import { CheckSaveButton } from "../../shared/controls/check-save-button";
import { type SentSave, useSaveCheck } from "../use-save-check";

const host = document.createElement("div");
document.body.append(host);

const SENT: SentSave = { commandId: "synthetic-command", workbookId: WORKBOOK };
const NOT_CHECKED = "Synthetic sentence for a check that was not made.";
const UNKNOWN: CheckResult = { status: "cannot-tell", message: NOT_CHECKED };

/** Answers the checks that are waiting, in the order they were asked. */
let waiting: { readonly resolve: (answer: CheckResult) => void; readonly reject: (reason: Error) => void }[];
const unexpected = (name: string) => vi.fn(() => Promise.reject(new Error(`${name} must never be called by a check.`)));
/** The whole save port, so that a write would be possible, and seen, if the hook ever tried one. */
const writes = {
  record: unexpected("record"),
  backfill: unexpected("backfill"),
  recoverRevision: unexpected("recoverRevision"),
  attach: unexpected("attach"),
};
const save = {
  ...writes,
  newCommandId: vi.fn(() => "a-second-command"),
  statementDates: vi.fn(() => Promise.resolve(null)),
  check: vi.fn<RemoteSave["check"]>(
    () =>
      new Promise((resolve, reject) => {
        waiting.push({ resolve, reject });
      }),
  ),
} satisfies RemoteSave;

const answered = vi.fn<(answer: CheckResult) => void>();

function Screen(props: { readonly on: Parameters<typeof useSaveCheck>[0] }): JSX.Element {
  const { checking, check } = useSaveCheck(props.on);
  return <CheckSaveButton checking={checking} onCheck={() => void check(NOT_CHECKED, answered)} />;
}

const HOLDING = { save, workbookId: WORKBOOK, sent: SENT };
function show(change: Partial<Parameters<typeof useSaveCheck>[0]> = {}): void {
  render(<Screen on={{ ...HOLDING, ...change }} />, host);
}
const button = (): HTMLButtonElement => host.querySelector("button") as HTMLButtonElement;
async function finished(): Promise<void> {
  await vi.waitFor(() => {
    expect(button().disabled).toBe(false);
  });
}
async function started(): Promise<void> {
  await vi.waitFor(() => {
    expect(button().disabled).toBe(true);
  });
}
/** Long enough for an answer that should have been dropped to arrive after all. */
const pause = (): Promise<void> => new Promise((done) => setTimeout(done, 50));

beforeEach(() => {
  waiting = [];
  show();
});
afterEach(() => {
  render(null, host);
  // Every test ends here, so no path of the hook can write, start a second command or read anything else.
  for (const write of Object.values(writes)) expect(write).not.toHaveBeenCalled();
  expect(save.newCommandId).not.toHaveBeenCalled();
  expect(save.statementDates).not.toHaveBeenCalled();
  vi.clearAllMocks();
});

it.each(statusesOf(CHECK_RESULTS))("hands on what the spreadsheet answers: %s", async (status) => {
  button().click();
  await started();
  expect(button().textContent).toBe("Checking the save…");
  waiting[0]?.resolve(CHECK_RESULTS[status]);
  await finished();
  expect(save.check).toHaveBeenCalledExactlyOnceWith(SENT.commandId, WORKBOOK);
  expect(answered).toHaveBeenCalledExactlyOnceWith(CHECK_RESULTS[status]);
});

it("still does not know when the check throws, and can be asked again", async () => {
  button().click();
  await started();
  waiting[0]?.reject(new Error("synthetic"));
  await finished();
  expect(answered).toHaveBeenCalledExactlyOnceWith(UNKNOWN);
  button().click();
  waiting[1]?.resolve(CHECK_RESULTS["not-recorded"]);
  await vi.waitFor(() => {
    expect(answered).toHaveBeenLastCalledWith(CHECK_RESULTS["not-recorded"]);
  });
});

it("still does not know when the check throws before it waits for anything", async () => {
  save.check.mockImplementationOnce(() => {
    throw new Error("synthetic");
  });
  button().click();
  await vi.waitFor(() => {
    expect(answered).toHaveBeenCalledExactlyOnceWith(UNKNOWN);
  });
});

it("still does not know when the screen cannot take the answer in", async () => {
  answered.mockImplementationOnce(() => {
    throw new Error("synthetic");
  });
  button().click();
  waiting[0]?.resolve(CHECK_RESULTS["not-recorded"]);
  await vi.waitFor(() => {
    expect(answered).toHaveBeenLastCalledWith(UNKNOWN);
  });
});

it("asks once when two presses arrive before a render", async () => {
  const first = button();
  first.click();
  first.click();
  await started();
  expect(save.check).toHaveBeenCalledOnce();
  waiting[0]?.resolve(CHECK_RESULTS["cannot-tell"]);
  await finished();
  expect(answered).toHaveBeenCalledOnce();
});

it("looks in the workbook the save was sent to after another one is connected", async () => {
  show({ workbookId: OTHER_WORKBOOK });
  button().click();
  expect(save.check).toHaveBeenCalledExactlyOnceWith(SENT.commandId, WORKBOOK);
  waiting[0]?.resolve(CHECK_RESULTS["cannot-tell"]);
  await vi.waitFor(() => {
    expect(answered).toHaveBeenCalledExactlyOnceWith(CHECK_RESULTS["cannot-tell"]);
  });
});

it.each([
  ["another workbook is connected", { workbookId: OTHER_WORKBOOK }],
  ["no workbook is connected", { workbookId: undefined }],
  ["the save port is gone", { save: undefined }],
] as const)("does not let an answer release the save when, during the check, %s", async (_when, change) => {
  for (const status of ["not-recorded", "recorded"] as const) {
    show();
    button().click();
    show(change);
    waiting.shift()?.resolve(CHECK_RESULTS[status]);
    await vi.waitFor(() => {
      expect(answered).toHaveBeenLastCalledWith(UNKNOWN);
    });
    await finished();
  }
  expect(answered).toHaveBeenCalledTimes(2);
  // "Saved, but not read back" releases nothing, and it must not be turned into less than it says.
  show();
  button().click();
  show(change);
  waiting.shift()?.resolve(CHECK_RESULTS["saved-not-reloaded"]);
  await vi.waitFor(() => {
    expect(answered).toHaveBeenLastCalledWith(CHECK_RESULTS["saved-not-reloaded"]);
  });
});

it.each([
  ["the save port is gone", { save: undefined }],
  ["the save was sent with no workbook connected", { sent: { ...SENT, workbookId: undefined } }],
] as const)("does not ask, and does not know, when %s", async (_when, change) => {
  show(change);
  button().click();
  await vi.waitFor(() => {
    expect(answered).toHaveBeenCalledExactlyOnceWith(UNKNOWN);
  });
  expect(save.check).not.toHaveBeenCalled();
});

it("does nothing when the screen holds no save", async () => {
  show({ sent: null });
  button().click();
  await pause();
  expect(save.check).not.toHaveBeenCalled();
  expect(answered).not.toHaveBeenCalled();
});

it.each([
  ["another save", { ...SENT, commandId: "a-later-command" }],
  ["the same command sent to another workbook", { ...SENT, workbookId: OTHER_WORKBOOK }],
])("ignores an answer that arrives once the screen holds %s", async (_what, sent) => {
  for (const end of ["resolve", "reject"] as const) {
    show();
    button().click();
    show({ sent });
    if (end === "resolve") waiting.shift()?.resolve(CHECK_RESULTS["not-recorded"]);
    else waiting.shift()?.reject(new Error("synthetic"));
    await pause();
    expect(button().disabled).toBe(false);
  }
  expect(answered).not.toHaveBeenCalled();
});

it("hands on the answer when the save was let go of just before it arrived", async () => {
  // The session drops its own record of a waiting change before it returns what it found.
  button().click();
  show({ sent: null });
  waiting[0]?.resolve(CHECK_RESULTS["not-recorded"]);
  await vi.waitFor(() => {
    expect(answered).toHaveBeenCalledExactlyOnceWith(CHECK_RESULTS["not-recorded"]);
  });
});

it.each(["resolve", "reject"] as const)("reports nothing to a screen that is gone (%s)", async (end) => {
  const logged = vi.spyOn(console, "error");
  button().click();
  render(null, host);
  if (end === "resolve") waiting[0]?.resolve(CHECK_RESULTS["not-recorded"]);
  else waiting[0]?.reject(new Error("synthetic"));
  await pause();
  expect(answered).not.toHaveBeenCalled();
  expect(logged).not.toHaveBeenCalled();
  logged.mockRestore();
});
