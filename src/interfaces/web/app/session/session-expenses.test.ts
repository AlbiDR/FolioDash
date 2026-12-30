import { describe, expect, it } from "vitest";
import { FakeGoogle } from "../../../../adapters/google/synthetic/fake-google";
import { date, interpret, januarySheet, OPENING } from "../../../../../tests/fixtures/saved-months";
import { createExpenseCache } from "../../../../adapters/browser/storage/expense-cache";
import { createLedgerCache, type KeyValueStore } from "../../../../adapters/browser/storage/ledger-cache";
import { readExpenses } from "../../../../adapters/google/direct-expenses";
import { createWorkbook } from "../../../../adapters/google/google-workbook";
import type { RestClient } from "../../../../adapters/google/rest";
import { presentStatement } from "../../../../adapters/fideuram/fideuram-presentation";
import { ZERO_CENTS } from "../../../../core/values/money";
import { Session } from "./session";

function world() {
  const google = new FakeGoogle();
  const values = new Map<string, string>();
  const storage: KeyValueStore = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
  let id = 0;
  const make = (rest: RestClient = google.client) =>
    new Session({
      clientId: "synthetic-client",
      interpret,
      present: presentStatement,
      signIn: google.signIn,
      rest,
      cache: createLedgerCache(() => storage),
      expenseCache: createExpenseCache(() => storage),
      now: () => 1_793_875_200_000,
      newId: () => `session-expense-${String(++id)}`,
    });
  const zeroDay = {
    date: date("2026-11-02"),
    amounts: [ZERO_CENTS, ZERO_CENTS, ZERO_CENTS, ZERO_CENTS, ZERO_CENTS] as const,
    expectedRevision: null,
  };
  return { google, make, values, zeroDay };
}

describe("portfolio and expenses sharing a session", () => {
  it("saves expenses without portfolio statements and rebuilds them on another session", async () => {
    const { make, google, zeroDay } = world();
    const session = make();
    await session.connect();
    await session.expenses.refresh();
    expect((await session.expenses.save(zeroDay)).status).toBe("saved");
    expect(session.state.ledger.snapshots).toHaveLength(0);
    const another = make();
    await another.connect();
    await another.expenses.refresh();
    expect(another.state.workbook?.id).toBe(session.state.workbook?.id);
    expect(another.expenses.state.days[0]?.amounts).toEqual(zeroDay.amounts);
    expect(google.workbooks.size).toBe(1);
    await session.idle();
    await another.idle();
  });
  it("restores a missing spending-only workbook from the checked device history", async () => {
    const { make, google, zeroDay } = world();
    const session = make();
    await session.connect();
    await session.expenses.refresh();
    await session.expenses.save(zeroDay);
    await session.idle();
    const originalId = session.state.workbook?.id ?? "";
    google.deleteWorkbook(originalId);
    const file = google.files.get(originalId);
    if (file) file.trashed = true;
    expect((await session.refresh()).status).toBe("needs-attention");
    expect((await session.restoreFromDevice()).status).toBe("restored");
    expect(session.state.workbook?.id).not.toBe(originalId);
    expect(session.expenses.state.days[0]?.amounts).toEqual(zeroDay.amounts);
    expect(session.state.ledger.snapshots).toHaveLength(0);
    expect((await readExpenses(google.client, google.token, session.state.workbook?.id ?? "")).status).toBe("ok");
    await session.idle();
  });
  it("recovers portfolio figures and expense correction history into the same replacement workbook", async () => {
    const { make, google, zeroDay } = world();
    const session = make();
    await session.connect();
    await session.expenses.refresh();
    const bank = interpret(januarySheet());
    if (!bank.ok) throw new Error("Synthetic statement failed");
    const recorded = await session.save.record(
      { date: date("2026-01-31"), statement: bank.statement, commands: OPENING },
      session.save.newCommandId(),
      session.state.ledger.revision,
    );
    expect(recorded.status).toBe("recorded");
    await session.expenses.save(zeroDay);
    await session.idle();
    const before = session.expenses.exportBackup();
    const originalId = session.state.workbook?.id ?? "";
    google.deleteWorkbook(originalId);
    const file = google.files.get(originalId);
    if (file) file.trashed = true;
    await session.refresh();
    expect((await session.restoreFromDevice()).status).toBe("restored");
    expect(session.state.ledger.snapshots).toHaveLength(1);
    expect(session.expenses.exportBackup()).toBe(before);
    await session.idle();
  });
  it("forgetting a device clears both copies and any pending expense state", async () => {
    const { make, values, zeroDay } = world();
    const session = make();
    await session.connect();
    await session.expenses.refresh();
    await session.expenses.save(zeroDay);
    expect(values.size).toBe(2);
    session.forget();
    expect(values.size).toBe(0);
    expect(session.expenses.state.days).toHaveLength(0);
    expect(session.state.mode).toBe("signed-out");
    await session.idle();
  });
  it("cannot repopulate either feature from a shared refresh completing after forget", async () => {
    const { make, google, values, zeroDay } = world();
    let hold = false;
    let release: () => void = () => undefined;
    let captured: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const started = new Promise<void>((resolve) => {
      captured = resolve;
    });
    const session = make(async (request) => {
      const response = await google.client(request);
      if (hold && request.method === "GET" && request.url.includes("/values/")) {
        captured();
        await gate;
      }
      return response;
    });
    await session.connect();
    await session.expenses.refresh();
    await session.expenses.save(zeroDay);
    await session.idle();
    hold = true;
    const pending = session.refresh();
    await started;
    session.forget();
    release();
    await pending;
    expect(session.state.mode).toBe("signed-out");
    expect(session.expenses.state.commands).toHaveLength(0);
    expect(values.size).toBe(0);
  });
  it("clears prior expense coverage before displaying a different connected workbook", async () => {
    const { make, google, values, zeroDay } = world();
    const session = make();
    await session.connect();
    await session.expenses.refresh();
    await session.expenses.save(zeroDay);
    await session.idle();
    const second = await createWorkbook(google.client, google.token);
    expect(second.ok).toBe(true);
    expect((await session.connect()).status).toBe("connected");
    expect(session.expenses.state.commands).toHaveLength(0);
    expect(values.has("foliodash.expenses.v1")).toBe(false);
    await session.expenses.refresh();
    expect(session.expenses.state.days).toHaveLength(0);
    await session.idle();
  });
});

/** A reopened device whose one-hour Google access has lapsed: the saved expense copy is shown, and nothing else has been checked yet. */
async function reopenedAfterLapse(rest?: RestClient) {
  const { make, zeroDay, google } = world();
  const first = make();
  await first.connect();
  await first.expenses.refresh();
  await first.expenses.save(zeroDay);
  await first.idle();
  const reopened = make(rest);
  expect(reopened.state.sheet).toBe("unchecked");
  expect(reopened.expenses.state.cached).toBe(true);
  expect(reopened.expenses.state.message).toBe("");
  return { reopened, zeroDay, google };
}

describe("expenses after Google access has lapsed", () => {
  it("Check records reads the saved expenses without the portfolio being checked first", async () => {
    const { reopened, zeroDay } = await reopenedAfterLapse();
    await reopened.expenses.refresh();
    expect(reopened.expenses.state.ready).toBe(true);
    expect(reopened.expenses.state.cached).toBe(false);
    expect(reopened.expenses.state.message).toBe("");
    expect(reopened.expenses.state.days[0]?.amounts).toEqual(zeroDay.amounts);
    expect(reopened.state.sheet).toBe("ok");
    await reopened.idle();
  });
  it("a quiet renewal that left the portfolio unchecked does not block Check records", async () => {
    const { reopened } = await reopenedAfterLapse();
    expect(await reopened.renewFromGesture({ sync: false })).toBe(true);
    expect(reopened.state.sheet).toBe("unchecked");
    await reopened.expenses.refresh();
    expect(reopened.expenses.state.ready).toBe(true);
    expect(reopened.expenses.state.message).toBe("");
    await reopened.idle();
  });
  it("keeps the saved copy and says Google could not check when the check fails", async () => {
    const unreachable: RestClient = () => Promise.resolve({ status: 503, json: () => Promise.resolve({}) });
    const { reopened, zeroDay } = await reopenedAfterLapse(unreachable);
    await reopened.expenses.refresh();
    expect(reopened.expenses.state.ready).toBe(false);
    expect(reopened.expenses.state.days[0]?.amounts).toEqual(zeroDay.amounts);
    expect(reopened.expenses.state.message).toContain("expenses on this device are kept");
    await reopened.idle();
  });
  it("a save still requires a checked portfolio and writes nothing to Google", async () => {
    const { reopened, zeroDay, google } = await reopenedAfterLapse();
    const before = google.files.size;
    const outcome = await reopened.expenses.save({ ...zeroDay, date: date("2026-11-03") });
    expect(outcome).toEqual({
      status: "not-saved",
      message: "Sync and check your Google Sheet in Your data before changing expenses.",
    });
    expect(google.files.size).toBe(before);
    await reopened.idle();
  });
  it("Save from a reopened device copy checks the workbook in the same press, then saves", async () => {
    const { reopened, zeroDay } = await reopenedAfterLapse();
    // An open draft pauses the check that normally follows a quiet renewal, so the workbook is still unchecked.
    expect(await reopened.renewFromGesture({ sync: false })).toBe(true);
    expect(reopened.state).toMatchObject({ mode: "device-copy", sheet: "unchecked" });
    const outcome = await reopened.saveExpense({ ...zeroDay, date: date("2026-11-03") });
    expect(outcome.status).toBe("saved");
    expect(reopened.state).toMatchObject({ mode: "online", sheet: "ok" });
    expect(reopened.expenses.state.days.map((day) => day.date)).toEqual(["2026-11-02", "2026-11-03"]);
    await reopened.idle();
  });
  it("Save from a device copy never overwrites a day that changed in Google meanwhile", async () => {
    const { reopened, zeroDay } = await reopenedAfterLapse();
    const outcome = await reopened.saveExpense(zeroDay);
    expect(outcome.status).toBe("conflict");
    expect(reopened.expenses.state.commands).toHaveLength(1);
    await reopened.idle();
  });
  it("Save from a device copy says nothing was sent when Google cannot be reached", async () => {
    const unreachable: RestClient = () => Promise.resolve({ status: 503, json: () => Promise.resolve({}) });
    const { reopened, zeroDay } = await reopenedAfterLapse(unreachable);
    const outcome = await reopened.saveExpense({ ...zeroDay, date: date("2026-11-03") });
    expect(outcome).toMatchObject({ status: "not-saved" });
    expect("message" in outcome ? outcome.message : "").toContain("nothing was sent");
    expect(reopened.expenses.state.pending).toBe(false);
    await reopened.idle();
  });
  it("Save from a device copy keeps an unresolved save unresolved when Google cannot be reached", async () => {
    const { google, make, zeroDay } = world();
    let down = false;
    const rest: RestClient = async (call) => {
      if (down) return { status: 503, json: () => Promise.resolve({}) };
      const answer = await google.client(call);
      if (call.method === "POST" && call.url.includes(":append")) {
        down = true;
        throw new Error("Synthetic answer lost");
      }
      return answer;
    };
    const session = make(rest);
    await session.connect();
    await session.expenses.refresh();
    expect((await session.saveExpense(zeroDay)).status).toBe("unknown");
    await session.idle();
    const reopened = make(rest);
    expect(reopened.state.sheet).toBe("unchecked");
    expect((await reopened.saveExpense(zeroDay)).status).toBe("unknown");
    expect(reopened.expenses.state.pending).toBe(true);
    await reopened.idle();
  });
});
