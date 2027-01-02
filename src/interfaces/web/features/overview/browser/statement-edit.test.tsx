import { render } from "preact";
import { useState } from "preact/hooks";
import { afterEach, expect, it, vi } from "vitest";
import type { RemoteSave, StatementChange } from "../../../../../applications/import/import-model";
import type { TakenBackStatement } from "../../../../../applications/session/session-model";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { changeStatement } from "../../../../../core/statements/statement-change";
import { formatDateLong } from "../../../../../core/values/iso-date";
import { demoLedger } from "../../../app/demo/demo-portfolio";
import { overviewFromLedger } from "../../../app/session/overview-from-ledger";
import type { Corrections } from "../../../presentation/statement-fix/corrections";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { FundView } from "../fund-view";
import { MonthsView } from "../months/months-view";
// In the app's order (app/main.tsx): motion reads its times and curves from the tokens.
import "../../../shared/tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/dialogs.css";
import "../styles/statement-history.css";
import "../../../presentation/statement-fix/statement-fix.css";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const START = demoLedger("typical");
const isin = START.funds[0]?.isin ?? "";
const NEWEST = START.snapshots.at(-1)?.date ?? "";
const overviewOf = (ledger: LedgerState) => overviewFromLedger(ledger, "recorded", undefined);

type Page = "fund" | "months";

/** A page over a pretend spreadsheet that deletes and puts back as the real one does. */
function show(page: Page, start: LedgerState = START, undo?: "not-saved" | "unknown") {
  const changes: StatementChange["kind"][] = [];
  const onNewFile = vi.fn<Corrections["onNewFile"]>();
  function Pretend() {
    const [{ ledger, takenBack }, setState] = useState<{
      readonly ledger: LedgerState;
      readonly takenBack: TakenBackStatement | null;
    }>({ ledger: start, takenBack: null });
    const save = {
      newCommandId: () => "one",
      check: vi.fn(),
      revise: (change: StatementChange) => {
        changes.push(change.kind);
        if (change.kind === "undo") {
          if (undo !== undefined) return Promise.resolve({ status: undo, message: "Synthetic." });
          setState({ ledger: start, takenBack: null });
          return Promise.resolve({ status: "recorded", ledger: start });
        }
        if (change.kind !== "remove") return Promise.resolve({ status: "unknown", message: "Lost." });
        const result = changeStatement(ledger, change.of, null, "next");
        if (!result.ok) throw new Error(result.message);
        setState({ ledger: result.state, takenBack: { date: change.of, replaced: false } });
        return Promise.resolve({ status: "recorded", ledger: result.state });
      },
    } as unknown as RemoteSave;
    const corrections: Corrections = {
      ledger,
      save,
      workbookId: "book",
      takenBack,
      overviewOf,
      onLock: () => undefined,
      onNewFile,
    };
    return page === "months" ? (
      <MonthsView model={overviewOf(ledger)} corrections={corrections} />
    ) : (
      <FundView
        model={overviewOf(ledger)}
        isin={isin}
        range="All"
        onRangeChange={() => undefined}
        corrections={corrections}
      />
    );
  }
  render(
    <PrivacyProvider hidden={false}>
      <Pretend />
    </PrivacyProvider>,
    host,
  );
  return { changes, onNewFile };
}

function button(words: string): HTMLButtonElement | undefined {
  return [...host.querySelectorAll("button")].find((each) => each.textContent.trim() === words);
}
async function press(words: string): Promise<void> {
  await vi.waitFor(() => {
    expect(button(words)?.closest("[inert]") ?? null).toBeNull();
    expect(button(words)).toBeDefined();
  });
  button(words)?.click();
}
const panel = (): HTMLDialogElement | null => host.querySelector<HTMLDialogElement>("#fix-statement");
/** Presses Edit and picks the first row: the newest statement of a fund, or a fund of the statement shown. */
async function open(page: Page): Promise<void> {
  await press("Edit statement");
  await vi.waitFor(() => {
    expect(host.querySelector(".fix-pick")).not.toBeNull();
  });
  expect(button("Cancel")).toBeDefined();
  expect(host.textContent).toContain(page === "fund" ? "Pick a statement" : "Pick a fund");
  host.querySelector<HTMLButtonElement>(".fix-pick")?.click();
  await vi.waitFor(() => {
    expect(panel()?.open).toBe(true);
    expect(panel()?.querySelector(".statement-whole")).not.toBeNull();
  });
}
/** A field is out of sight once it has finished leaving. */
const fields = (): number => host.querySelectorAll("#fix-statement #fix-value").length;
/** The second press of a double click is ignored, so a confirming press comes a moment later. */
const moment = () => new Promise((done) => setTimeout(done, 550));

it.each(["fund", "months"] as const)("opens the statement's panel from Edit on the %s page", async (page) => {
  show(page);
  await open(page);
  expect(panel()?.querySelector("h2")?.textContent).toBe(`Edit ${formatDateLong(NEWEST as never)}`);
  expect(button("Delete statement")).toBeDefined();
  expect(panel()?.textContent).toContain("Use a new file");
});

it("asks before deleting, with the fields out of the way, and keeps the statement when told to", async () => {
  const { changes } = show("months");
  await open("months");
  await press("Delete statement");
  await vi.waitFor(() => {
    expect(fields()).toBe(0);
  });
  expect(panel()?.textContent).toContain("You can put it back until your next change.");
  expect(panel()?.textContent).not.toContain("for all");
  await press("Keep it");
  await vi.waitFor(() => {
    expect(fields()).toBe(1);
  });
  expect(changes).toEqual([]);
  expect(panel()?.open).toBe(true);
});

it("says on a fund's page that the statement goes for all funds, deletes it and puts it back", async () => {
  const { changes } = show("fund");
  await open("fund");
  await press("Delete statement");
  const funds = Object.keys(START.snapshots.at(-1)?.holdings ?? {}).length;
  await vi.waitFor(() => {
    expect(panel()?.textContent).toContain(`is deleted for all ${String(funds)} funds, not only this one.`);
  });
  await moment();
  await press("Yes, for all funds");
  await vi.waitFor(() => {
    expect(host.textContent).toContain(`${formatDateLong(NEWEST as never)} is deleted for all funds.`);
  });
  expect(host.textContent).toContain("Saved");
  await press("Put it back");
  await vi.waitFor(() => {
    expect(changes).toEqual(["remove", "undo"]);
    expect(button("Put it back")).toBeUndefined();
  });
});

it("hands a chosen file over only after it is said what it replaces", async () => {
  const { changes, onNewFile } = show("months");
  await open("months");
  /** A new list of files each time: taking one empties the control. */
  const choose = (): void => {
    const input = panel()?.querySelector<HTMLInputElement>("#fix-new-file") as HTMLInputElement;
    const chosen = new DataTransfer();
    chosen.items.add(new File(["synthetic"], "synthetic.xlsx"));
    input.files = chosen.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  choose();
  await vi.waitFor(() => {
    expect(panel()?.textContent).toContain("synthetic.xlsx takes the place of the whole statement.");
    expect(fields()).toBe(0);
  });
  await press("Back");
  await vi.waitFor(() => {
    expect(fields()).toBe(1);
  });
  expect(onNewFile).not.toHaveBeenCalled();
  choose();
  await press("Check it");
  await vi.waitFor(() => {
    expect(onNewFile).toHaveBeenCalledTimes(1);
  });
  expect(onNewFile.mock.calls[0]?.[0]).toBe(NEWEST);
  expect(onNewFile.mock.calls[0]?.[1].map((file) => file.name)).toEqual(["synthetic.xlsx"]);
  expect(panel()?.open).toBe(false);
  expect(changes).toEqual([]);
});

it("answers the delete question with Escape and leaves the panel open", async () => {
  show("months");
  await open("months");
  await press("Delete statement");
  await vi.waitFor(() => {
    expect(document.activeElement?.textContent.trim()).toBe("Keep it");
  });
  const { userEvent } = await import("vitest/browser");
  await userEvent.keyboard("{Escape}");
  await vi.waitFor(() => {
    expect(fields()).toBe(1);
  });
  expect(panel()?.open).toBe(true);
});

/** Deletes the statement whose panel is open. */
async function remove(words = "Yes, delete it"): Promise<void> {
  await press("Delete statement");
  await moment();
  await press(words);
}
const sentence = (on: string): string => `${formatDateLong(on as never)} is deleted`;
/** One statement holding one fund. */
const ONE: LedgerState = {
  ...START,
  funds: START.funds.slice(0, 1),
  snapshots: START.snapshots.slice(0, 1).map((snapshot) => ({
    ...snapshot,
    holdings: Object.fromEntries(Object.entries(snapshot.holdings).filter(([id]) => id === isin)),
  })),
};
const ONLY = ONE.snapshots[0]?.date ?? "";

it.each(["not-saved", "unknown"] as const)(
  "goes on saying the statement is deleted when putting it back answers %s",
  async (answer) => {
    show("months", START, answer);
    await open("months");
    await remove();
    await press("Put it back");
    await vi.waitFor(() => {
      expect(host.textContent).toContain(answer === "unknown" ? "Check what happened" : "Synthetic.");
    });
    expect(host.textContent).toContain(sentence(NEWEST));
    expect(host.textContent).not.toContain("is updated.");
  },
);

it.each(["fund", "months"] as const)(
  "still says Saved and offers the way back when the only statement goes, on the %s page",
  async (page) => {
    const { changes } = show(page, ONE);
    await open(page);
    await press("Delete statement");
    // One fund is never called all funds.
    await vi.waitFor(() => {
      expect(panel()?.textContent).toContain("with its 1 fund.");
    });
    expect(panel()?.textContent).not.toContain("for all");
    await moment();
    await press("Yes, delete it");
    await vi.waitFor(() => {
      expect(host.querySelector(".fix-saved")?.textContent).toContain(`${sentence(ONLY)}.`);
      expect(document.activeElement?.textContent.trim()).toBe("Put it back");
    });
    await press("Put it back");
    await vi.waitFor(() => {
      expect(changes).toEqual(["remove", "undo"]);
      expect(button("Edit statement")).toBeDefined();
    });
  },
);

it("stays on an older month when its statement is deleted from Month by month", async () => {
  show("months");
  const select = host.querySelector<HTMLSelectElement>(".statement-field select") as HTMLSelectElement;
  // The month after the first, which the statements around it still give a value once its own is gone.
  const older = [...select.options].at(-2)?.value ?? "";
  const shown = host.querySelector(".month-summary .hero-value")?.textContent;
  select.value = older;
  select.dispatchEvent(new Event("change", { bubbles: true }));
  await vi.waitFor(() => {
    expect(host.querySelector(".month-summary time")?.getAttribute("datetime")).toBe(older);
  });
  await open("months");
  await remove();
  await vi.waitFor(() => {
    expect(host.querySelector(".fix-saved")?.textContent).toContain("is deleted.");
  });
  expect(host.querySelector(".month-summary time")?.getAttribute("datetime")).toBe(older);
  expect(host.querySelector(".month-summary .hero-value")?.textContent).not.toBe(shown);
});
