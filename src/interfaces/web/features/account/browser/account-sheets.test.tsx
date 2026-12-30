// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { UseSheetOutcome } from "../../../../../applications/session/session-model";
import type { SheetsFound } from "../../../../../applications/session/sheets-model";
import { date } from "../../../../../../tests/fixtures/session/session-test-support";
import { WORKBOOK, oneMonth } from "../../../../../../tests/fixtures/saves/outcomes";
import { offers, press, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { AccountView } from "../account-view";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const unused = () => Promise.reject(new Error("The test did not expect this action."));
const FULLER = {
  workbook: { id: "fuller", url: "https://example.test/fuller" },
  made: new Date(2026, 11, 3).getTime(),
  holds: { statements: [date("2026-01-31"), date("2026-02-28")], expenseDays: 4 },
};

async function open(sheets: SheetsFound) {
  const useSheet = vi.fn<(id: string) => Promise<UseSheetOutcome>>(() =>
    Promise.resolve({ status: "failed", failure: "network" }),
  );
  render(
    <AccountView
      state={{
        mode: "online",
        connection: "connected",
        ledger: oneMonth(),
        workbook: { id: WORKBOOK, url: "https://example.test/synthetic" },
        syncedAt: 1_700_000_000_000,
        sheet: "ok",
        trailingRows: 0,
        sheets,
      }}
      now={1_700_000_000_000}
      clientConfigured
      actions={{
        connect: unused,
        refresh: unused,
        reconnect: unused,
        restore: unused,
        verify: unused,
        tidy: unused,
        forget: () => undefined,
        checkPrices: () => Promise.resolve(),
        addPriceKey: unused,
        removePriceKey: unused,
        checkFolder: () => Promise.resolve(),
        placeInFolder: unused,
        checkBackups: () => Promise.resolve(),
        chooseBackups: unused,
        backUp: unused,
        restoreBackup: unused,
        setClientId: () => false,
        useSheet,
      }}
    />,
    host,
  );
  await settle();
  return useSheet;
}
const card = () => host.querySelector<HTMLElement>(".account-sheets");

describe("another sheet, on Your data", () => {
  it("is not mentioned while there is only one", async () => {
    await open({ inTrash: false, others: [] });
    expect(card()).toBeNull();
    expect(host.querySelector(".safety-answer")?.textContent).toBe("Yes, saved and checked");
  });

  it("shows what each one holds, and is used only after a yes", async () => {
    const useSheet = await open({ inTrash: false, others: [FULLER] });
    expect(host.querySelector(".safety-answer")?.textContent).toBe("You have two FolioDash sheets");
    expect(card()?.textContent).toContain("2 statements, the last from 28 February 2026. 4 days of work expenses.");
    await press(host, "Use this sheet");
    expect(useSheet).not.toHaveBeenCalled();
    await press(host, "Yes, use it");
    expect(useSheet.mock.calls).toEqual([["fuller"]]);
    expect(host.textContent).toContain("Still using the same sheet");
  });

  it("never offers one whose records failed their checks", async () => {
    await open({ inTrash: false, others: [{ ...FULLER, holds: null }] });
    expect(card()?.textContent).toContain("cannot be used here");
    expect(offers(host)).not.toContain("Use this sheet");
  });

  it("says that the sheet in use is in the trash", async () => {
    await open({ inTrash: true, others: [] });
    expect(card()?.textContent).toContain("take it out of the trash in Google Drive");
    expect(host.querySelector(".safety-answer")?.getAttribute("data-tone")).toBe("act");
  });
});
