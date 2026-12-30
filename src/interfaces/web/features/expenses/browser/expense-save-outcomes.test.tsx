import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { ExpenseSaveOutcome } from "../../../../../applications/session/expense-model";
import { date } from "../../../../../../tests/fixtures/ledger-builders";
import { EXPENSE_OUTCOMES, statusesOf } from "../../../../../../tests/fixtures/saves/outcomes";
import {
  chooseFile,
  field,
  offers,
  openRows,
  press,
  settle,
  type,
} from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { ExpenseDataTools } from "../expense-data-tools";
import { ExpensesView } from "../expenses-view";

// What Expenses and its backup tools allow after each outcome of a save, a restore and a check. Pinned before the
// shared rule for an uncertain save took over, and unchanged after it.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

type Answer = () => ExpenseSaveOutcome | Promise<ExpenseSaveOutcome>;

describe("saving a day", () => {
  const CHECK = "Check save outcome";
  const SAVE = "Save incomplete day";
  const locks: boolean[] = [];
  const checking: boolean[] = [];

  async function saveWith(...answers: readonly Answer[]) {
    const left = [...answers];
    const sent: unknown[] = [];
    checking.length = 0;
    locks.length = 0;
    render(
      <PrivacyProvider hidden={false}>
        <ExpensesView
          days={[]}
          today={date("2026-11-04")}
          mode="online"
          ready
          onSave={async (request, check) => {
            sent.push(request);
            checking.push(check);
            const next = left.shift();
            if (next === undefined) throw new Error("A save was sent that the test did not expect.");
            return next();
          }}
          onDirtyChange={(locked) => {
            locks.push(locked);
          }}
        />
      </PrivacyProvider>,
      host,
    );
    await settle();
    await type(host, "#expense-0", "12,50");
    await press(host, SAVE);
    return sent;
  }
  const now = () => ({
    locked: locks.at(-1),
    draft: field(host, "#expense-0").value,
    editable: !field(host, "#expense-0").disabled,
    save: offers(host).includes(SAVE),
    check: offers(host).includes(CHECK),
  });

  const HELD = { locked: true, draft: "12,50", editable: false, save: false, check: true };
  const DRAFT = { locked: true, draft: "12,50", editable: true, save: true, check: false };
  const AFTER_SAVE: Readonly<Record<ExpenseSaveOutcome["status"], unknown>> = {
    saved: { locked: false, draft: "", editable: true, save: false, check: false },
    conflict: DRAFT,
    "not-saved": DRAFT,
    unknown: HELD,
  };
  it.each(statusesOf(AFTER_SAVE))("%s", async (status) => {
    const sent = await saveWith(() => EXPENSE_OUTCOMES[status]);
    await expect.poll(now).toEqual(AFTER_SAVE[status]);
    expect(sent).toHaveLength(1);
  });
  it.each(statusesOf(AFTER_SAVE))("draws a tick only for a confirmed save, never otherwise: %s", async (status) => {
    const tick = () => host.querySelector(".expense-save-button .work-mark[data-done='true']");
    await saveWith(() => EXPENSE_OUTCOMES[status]);
    await expect.poll(now).toEqual(AFTER_SAVE[status]);
    await expect.poll(() => tick() !== null).toBe(status === "saved");
    if (status !== "saved") return;
    await type(host, "#expense-0", "3,00");
    await expect.poll(tick).toBeNull();
  });
  it("a save that throws is held like an unknown one", async () => {
    await saveWith(() => Promise.reject(new Error("synthetic")));
    await expect.poll(now).toEqual(HELD);
  });
  it.each(statusesOf(AFTER_SAVE))("then a check: %s", async (status) => {
    const sent = await saveWith(
      () => EXPENSE_OUTCOMES.unknown,
      () => EXPENSE_OUTCOMES[status],
    );
    await press(host, CHECK);
    await expect.poll(now).toEqual(AFTER_SAVE[status]);
    // A check asks about the very request that was sent, never about an edited one.
    expect(sent[1]).toBe(sent[0]);
    expect(checking).toEqual([false, true]);
  });
});

describe("a readable tab that turns out to be behind the saved records", () => {
  const SAVED = "Saved to your spreadsheet.";
  const BEHIND =
    "Your saved entries are in your spreadsheet. Its readable expense view needs a refresh; saving again is not needed.";
  const said = () => host.querySelector(".expense-save-feedback:not(.expense-saved-state)")?.textContent ?? "";

  function draw(viewBehind: boolean, more: { readonly pending?: boolean; readonly answer?: ExpenseSaveOutcome } = {}) {
    render(
      <PrivacyProvider hidden={false}>
        <ExpensesView
          days={[]}
          today={date("2026-11-04")}
          mode="online"
          ready
          pending={more.pending === true}
          viewBehind={viewBehind}
          onSave={() => Promise.resolve(more.answer ?? EXPENSE_OUTCOMES.saved)}
        />
      </PrivacyProvider>,
      host,
    );
    return settle();
  }

  it("takes the place of Saved when the news comes, and gives it back once the tab is refreshed", async () => {
    await draw(false);
    await type(host, "#expense-0", "12,50");
    await press(host, "Save incomplete day");
    await expect.poll(said).toBe(SAVED);
    await draw(true);
    await expect.poll(said).toBe(BEHIND);
    await draw(false);
    await expect.poll(said).toBe(SAVED);
  });
  it("reaches the person on another day too, and steps aside for a draft", async () => {
    await draw(true);
    await expect.poll(said).toBe(BEHIND);
    await type(host, "#expense-0", "12,50");
    await expect.poll(said).not.toContain("saved entries");
    expect(host.querySelector(".expense-saved-state")?.textContent).toBe("Your changes are not saved yet.");
  });
  it.each(["not-saved", "unknown", "conflict"] as const)("never covers an answer that is %s", async (status) => {
    const answer = EXPENSE_OUTCOMES[status];
    await draw(true, { answer });
    await type(host, "#expense-0", "12,50");
    await press(host, "Save incomplete day");
    await expect.poll(said).toContain("message" in answer ? answer.message : "missing");
    expect(said()).not.toContain("saved entries");
  });
  it("leaves the words about something else until the next day is opened", async () => {
    await draw(true);
    await type(host, "#expense-0", "12,50");
    await press(host, "Discard draft");
    await expect.poll(said).toBe("Draft discarded. Saved entries have not changed.");
  });
  it("says nothing beside a save that was never confirmed", async () => {
    await draw(true, { pending: true });
    expect(said()).toBe("");
  });
});

describe("restoring an expense backup", () => {
  const RESTORE = "Restore expense history";
  const YES = "Yes, restore it";
  const CHECK = "Check original recovery or save";
  const locks: boolean[] = [];

  async function restoreWith(restore: Answer, check: Answer = () => EXPENSE_OUTCOMES.unknown) {
    const asked = { restores: 0, checks: 0 };
    const lock = (locked: boolean): void => {
      locks.push(locked);
    };
    locks.length = 0;
    render(
      <ExpenseDataTools
        days={0}
        commands={0}
        conflicts={0}
        initialized={false}
        ready
        connected
        pending={false}
        onExport={() => ""}
        onPreview={() => ({ days: 1, commands: 1, conflicts: 0 })}
        onRestore={async () => {
          asked.restores += 1;
          return restore();
        }}
        onCheck={async () => {
          asked.checks += 1;
          return check();
        }}
        onSync={() => Promise.resolve()}
        onLock={lock}
      />,
      host,
    );
    await settle();
    openRows(host);
    const tools = host.querySelector<HTMLDetailsElement>(".more > details");
    if (tools === null) throw new Error("The restore tools are missing.");
    tools.open = true;
    await chooseFile(host, "input[type=file]", "{}");
    await expect.poll(() => host.querySelector(".review-adjustments")).not.toBeNull();
    await press(host, RESTORE);
    expect(asked.restores).toBe(0);
    await press(host, YES);
    return asked;
  }
  const now = () => ({
    locked: locks.at(-1),
    fileOffered: !field(host, "input[type=file]").disabled,
    offers: offers(host).filter((label) => label === RESTORE || label === CHECK),
  });

  const HELD = { locked: true, fileOffered: false, offers: [CHECK] };
  /** Nothing is held and the backup is kept, but its yes is spent: the button asks again. */
  const AGAIN = { locked: false, fileOffered: true, offers: [RESTORE] };
  const AFTER: Readonly<Record<ExpenseSaveOutcome["status"], unknown>> = {
    saved: { locked: false, fileOffered: true, offers: [] },
    conflict: AGAIN,
    "not-saved": AGAIN,
    unknown: HELD,
  };
  it.each(statusesOf(AFTER))("%s", async (status) => {
    const asked = await restoreWith(() => EXPENSE_OUTCOMES[status]);
    await expect.poll(now).toEqual(AFTER[status]);
    expect(asked).toEqual({ restores: 1, checks: 0 });
    if (AFTER[status] !== AGAIN) return;
    expect(offers(host)).not.toContain(YES);
    await press(host, RESTORE);
    expect(offers(host)).toContain(YES);
    expect(asked.restores).toBe(1);
  });
  it("a restore that throws is held like an unknown one", async () => {
    await restoreWith(() => Promise.reject(new Error("synthetic")));
    await expect.poll(now).toEqual(HELD);
  });
  it("only an unknown one is drawn as unknown", async () => {
    await restoreWith(() => EXPENSE_OUTCOMES.unknown);
    await expect.poll(() => host.querySelectorAll(".notice-unknown").length).toBe(1);
    await press(host, CHECK);
    await expect.poll(() => host.querySelectorAll(".notice-unknown").length).toBe(1);
    render(null, host);
    await restoreWith(() => EXPENSE_OUTCOMES["not-saved"]);
    await expect.poll(now).toEqual(AFTER["not-saved"]);
    expect(host.querySelectorAll(".notice-unknown").length).toBe(0);
  });
  it.each(statusesOf(AFTER))("then a check: %s", async (status) => {
    const asked = await restoreWith(
      () => EXPENSE_OUTCOMES.unknown,
      () => EXPENSE_OUTCOMES[status],
    );
    await press(host, CHECK);
    await expect.poll(now).toEqual(AFTER[status]);
    expect(asked).toEqual({ restores: 1, checks: 1 });
  });
});
