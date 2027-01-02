// The three places that open the panel that edits a saved statement, over one small history and a pretend spreadsheet.
import { h, render } from "preact";
import { useState } from "preact/hooks";
import { expect, vi } from "vitest";
import type { RemoteSave, StatementChange } from "../../../src/applications/import/import-model";
import type { TakenBackStatement } from "../../../src/applications/session/session-model";
import { EMPTY_LEDGER, type LedgerState } from "../../../src/core/portfolio/ledger";
import { type FundCommand, applyImport } from "../../../src/core/statements/import-plan";
import { amendStatements } from "../../../src/core/statements/statement-change";
import { type IsoDate, formatDateLong } from "../../../src/core/values/iso-date";
import { overviewFromLedger } from "../../../src/interfaces/web/app/session/overview-from-ledger";
import { SavedStatements } from "../../../src/interfaces/web/features/import/saved/saved-statements";
import { FundView } from "../../../src/interfaces/web/features/overview/fund-view";
import { MonthsView } from "../../../src/interfaces/web/features/overview/months/months-view";
import { PrivacyProvider } from "../../../src/interfaces/web/presentation/privacy/privacy";
import { command, date, euros, fundStatement, syntheticIsin } from "../ledger-builders";

export const host = document.createElement("div");
document.body.append(host);
export function clear(): void {
  render(null, host);
  host.replaceChildren();
}

export const [A, B, C, SOLD, LAST] = ["FUNDA", "FUNDB", "FUNDC", "FUNDS", "FUNDL"].map(syntheticIsin) as [
  string,
  string,
  string,
  string,
  string,
];
export const JANUARY = date("2026-01-31");
export const FEBRUARY = date("2026-02-28");
export const MARCH = date("2026-03-31");

export function historyOf(
  ...months: readonly (readonly [IsoDate, readonly (readonly [string, number])[], readonly FundCommand[]])[]
): LedgerState {
  return months.reduce<LedgerState>((state, [on, listed, commands]) => {
    const applied = applyImport(state, fundStatement(listed), on, commands, `r-${on}`, "valuation-date");
    if (!applied.ok) throw new Error(applied.issues[0]?.message);
    return applied.state;
  }, EMPTY_LEDGER);
}
export const start = (isin: string, paid: number) => command(isin, "Start", { openingNetInvested: euros(paid) });
export const add = (isin: string, paid: number) => command(isin, "Add", { moneyIn: euros(paid) });

export const january = [
  JANUARY,
  [
    [A, 1100],
    [B, 500],
  ],
  [start(A, 1000), start(B, 400)],
] as const;
/** A and B start the history, C and SOLD join in February, SOLD is sold in March and LAST is only in March. */
export const HISTORY = historyOf(
  january,
  [
    FEBRUARY,
    [
      [A, 1150],
      [B, 520],
      [C, 300],
      [SOLD, 80],
    ],
    [command(A, "Keep"), command(B, "Keep"), add(C, 290), add(SOLD, 75)],
  ],
  [
    MARCH,
    [
      [A, 1200],
      [B, 530],
      [C, 310],
      [LAST, 60],
    ],
    [
      command(A, "Keep"),
      command(B, "Keep"),
      command(C, "Keep"),
      command(SOLD, "Close", { moneyOut: euros(90) }),
      add(LAST, 55),
    ],
  ],
);

export const PLACES = ["fund", "months", "saved"] as const;
export type Place = (typeof PLACES)[number];

/** One of the three places over a pretend spreadsheet that corrects and puts back as the real one does. */
export function show(place: Place, isin: string, { start: from = HISTORY, hidden = false } = {}) {
  const sent: StatementChange[] = [];
  const now = { ledger: from };
  const overviewOf = (ledger: LedgerState) => overviewFromLedger(ledger, "recorded", undefined);
  function Pretend() {
    const [{ ledger, takenBack }, setState] = useState<{
      readonly ledger: LedgerState;
      readonly takenBack: TakenBackStatement | null;
    }>({ ledger: from, takenBack: null });
    now.ledger = ledger;
    const save = {
      newCommandId: () => "one",
      check: vi.fn(),
      revise: (change: StatementChange) => {
        sent.push(change);
        if (change.kind !== "amend") {
          setState({ ledger: from, takenBack: null });
          return Promise.resolve({ status: "recorded", ledger: from });
        }
        const result = amendStatements(ledger, change.of, change.funds, "next", change.date, change.changes);
        if (!result.ok) throw new Error(result.message);
        setState({ ledger: result.state, takenBack: { date: change.of, replaced: true } });
        return Promise.resolve({ status: "recorded", ledger: result.state });
      },
    } as unknown as RemoteSave;
    const shared = { save, workbookId: "book", takenBack, overviewOf };
    const corrections = { ...shared, ledger, onLock: () => undefined, onNewFile: () => undefined };
    if (place === "saved") {
      const actions = { ...shared, disabled: false, onReplace: () => undefined, onRecord: () => undefined };
      return h(SavedStatements, { ledger, actions });
    }
    const model = overviewOf(ledger);
    return place === "months"
      ? h(MonthsView, { model, corrections })
      : h(FundView, { model, isin, range: "All", onRangeChange: () => undefined, corrections });
  }
  render(h(PrivacyProvider, { hidden, children: h(Pretend, null) }), host);
  return { sent, now };
}

export function find(selector: string): HTMLElement {
  const found = host.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`nothing matches ${selector}`);
  return found;
}
export function button(words: string): HTMLButtonElement | undefined {
  return [...host.querySelectorAll("button")].find(
    (each) => each.textContent.trim() === words && each.closest("[inert]") === null,
  );
}
export async function press(words: string): Promise<void> {
  await vi.waitFor(() => {
    expect(button(words)).toBeDefined();
  });
  button(words)?.click();
}
export async function choose(selector: string, value: string): Promise<void> {
  const select = find(selector) as HTMLSelectElement;
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
  await vi.waitFor(() => {
    expect((find(selector) as HTMLSelectElement).value).toBe(value);
  });
}
export async function typeIn(id: string, words: string): Promise<void> {
  await vi.waitFor(() => {
    find(`#${id}`);
  });
  const field = find(`#${id}`) as HTMLInputElement;
  field.value = words;
  field.dispatchEvent(new Event("input", { bubbles: true }));
}
export const said = (): string => find("#fix-statement").textContent;
/** Opens the statement of `on` in the panel, on the figures of `isin`. */
export async function open(place: Place, on: IsoDate, isin: string): Promise<void> {
  if (place === "months") await choose(".statement-field select", on);
  await press("Edit statement");
  // Month by month shows one statement and lists its funds; the other two list statements.
  const row = `button[aria-label="Edit ${place === "months" ? nameOf(isin) : formatDateLong(on)}"]`;
  await vi.waitFor(() => {
    find(row);
  });
  find(row).click();
  await vi.waitFor(() => {
    expect((find("#fix-statement") as HTMLDialogElement).open).toBe(true);
    expect(said()).toContain(`Edit ${formatDateLong(on)}`);
  });
  if (place === "saved") await choose("#fix-fund", isin);
  if (place === "months") expect((find("#fix-fund") as HTMLSelectElement).value).toBe(isin);
}
export async function save(): Promise<void> {
  const submit = find('.statement-fix button[type="submit"]') as HTMLButtonElement;
  await vi.waitFor(() => {
    expect(submit.disabled).toBe(false);
  });
  submit.click();
  await vi.waitFor(() => {
    expect(host.querySelector(".fix-saved")?.textContent).toContain("Saved");
  });
}
export const nameOf = (isin: string) => HISTORY.funds.find((fund) => fund.isin === isin)?.name ?? "";
export const lineOf = (ledger: LedgerState, on: IsoDate, isin: string) =>
  ledger.snapshots.find((snapshot) => snapshot.date === on)?.holdings[isin];
