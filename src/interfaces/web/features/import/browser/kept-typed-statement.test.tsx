// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { createTypedDraftStore } from "../../../../../adapters/browser/storage/import-draft-store";
import { buildManualSheet } from "../../../../../adapters/fideuram/fideuram-manual-sheet";
import type { RemoteSave } from "../../../../../applications/import/import-model";
import { EMPTY_LEDGER, type LedgerState } from "../../../../../core/portfolio/ledger";
import { applyImport } from "../../../../../core/statements/import-plan";
import { command, date, euros } from "../../../../../../tests/fixtures/ledger-builders";
import { RECORD_RESULTS } from "../../../../../../tests/fixtures/saves/outcomes";
import { answerTo, field, press, settle, type } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { ManualEntry } from "../manual/manual-entry";

// A typed statement is kept on the device while it is typed, for its own spreadsheet and for the statement it follows.
const host = document.createElement("div");
document.body.append(host);
const FUND = "US0378331005";
const KEY = "synthetic-typed-statement";
const drafts = createTypedDraftStore(() => localStorage, KEY);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
  localStorage.removeItem(KEY);
});

function ledger(): LedgerState {
  const first = applyImport(
    EMPTY_LEDGER,
    { funds: [{ isin: FUND, name: "Synthetic Equity", marketValue: euros(10_000) }], fundsSubtotal: euros(10_000) },
    date("2026-10-31"),
    [command(FUND, "Start", { openingNetInvested: euros(8_000) })],
    "synthetic-1",
    "valuation-date",
  );
  if (!first.ok) throw new Error(JSON.stringify(first.issues));
  return first.state;
}
const LEDGER = ledger();
const save = {
  cadence: "valuation-date",
  newCommandId: () => "synthetic-command",
  record: () => Promise.resolve(RECORD_RESULTS["not-saved"]),
} as unknown as RemoteSave;
const unsaved: boolean[] = [];

async function open({ connected = true, from = LEDGER } = {}): Promise<void> {
  render(
    <PrivacyProvider hidden={false}>
      <ManualEntry
        ledger={from}
        {...(connected ? { save } : {})}
        workbookId={connected ? "synthetic-workbook" : undefined}
        buildSheet={buildManualSheet}
        units={[]}
        drafts={drafts}
        createRevision={() => "synthetic-2"}
        onRecord={() => undefined}
        onUnsaved={(value) => unsaved.push(value)}
      />
    </PrivacyProvider>,
    host,
  );
  await settle();
}
const leave = async (): Promise<void> => {
  render(null, host);
  await settle();
};
const step = (): HTMLElement | null => host.querySelector<HTMLElement>(".manual-step:not([hidden])");
const heading = (): string => step()?.querySelector("h3")?.textContent ?? "";
const typeValue = async (): Promise<void> => {
  await answerTo(host, "Did you buy or sell any funds since 31 Oct?", "No");
  await press(host, "Continue");
  await type(host, `#held-${FUND}-value`, "10˙020,50");
};

it("comes back at the step it was left on, and can be started over", async () => {
  await open();
  await typeValue();
  await vi.waitFor(() => {
    expect(step()?.textContent).toContain("What you typed is kept if you leave this page.");
    expect(unsaved.at(-1)).toBe(false);
  });
  await leave();
  await open();
  expect(heading()).toBe("What is each fund worth now?");
  expect(field(host, `#held-${FUND}-value`).value).toBe("10˙020,50");
  expect(host.textContent).toContain("This is what you typed before");
  await press(host, "Start over");
  expect(heading()).toBe("Did you buy or sell any funds since 31 Oct?");
  await expect.poll(() => localStorage.getItem(KEY)).toBeNull();
});

it("is gone once it is saved, and is not offered after another statement was saved", async () => {
  await open({ connected: false });
  await typeValue();
  await leave();
  expect(localStorage.getItem(KEY)).not.toBeNull();
  await open({ connected: false, from: EMPTY_LEDGER });
  expect(host.textContent).not.toContain("This is what you typed before");
  await leave();
  await open({ connected: false });
  expect(host.textContent).toContain("This is what you typed before");
  await press(host, "Check before saving");
  await expect.poll(heading).toBe("Is this right?");
  await press(host, "Yes, save it");
  await expect.poll(() => localStorage.getItem(KEY)).toBeNull();
});

it("keeps the box of a share count that came back open while it is emptied and typed again", async () => {
  await open();
  await answerTo(host, "Did you buy or sell any funds since 31 Oct?", "No");
  await press(host, "Continue");
  await press(host, "Add shares");
  await type(host, `#held-${FUND}-shares`, "41");
  await vi.waitFor(() => {
    expect(unsaved.at(-1)).toBe(false);
  });
  await leave();
  await open();
  const box = field(host, `#held-${FUND}-shares`);
  expect(box.value).toBe("41");
  box.focus();
  await type(host, `#held-${FUND}-shares`, "");
  await settle();
  expect(box.closest("[inert], [data-present=false]")).toBeNull();
  expect(document.activeElement).toBe(box);
});
