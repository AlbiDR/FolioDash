// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  BackupOutcome,
  BackupPlace,
  BackupSettings,
  RestoreBackupOutcome,
} from "../../../../../applications/session/backup-model";
import type { SessionState } from "../../../../../applications/session/session-model";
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

const KEPT: Extract<BackupPlace, { status: "kept" }> = {
  status: "kept",
  settings: { every: "week", keep: 8 },
  backups: [
    { id: "new", made: new Date(2026, 11, 21).getTime(), kind: "regular", statements: 3, last: null },
    { id: "old", made: new Date(2026, 11, 14).getTime(), kind: "regular", statements: 2, last: null },
  ],
};
const unused = () => Promise.reject(new Error("The test did not expect this action."));

async function open(backups: BackupPlace, change: Partial<SessionState> = {}) {
  const actions = {
    checkBackups: vi.fn(() => Promise.resolve()),
    chooseBackups: vi.fn<(settings: BackupSettings) => Promise<boolean>>(() => Promise.resolve(false)),
    backUp: vi.fn((): Promise<BackupOutcome> => Promise.resolve({ status: "kept", made: true })),
    restoreBackup: vi.fn<(id: string) => Promise<RestoreBackupOutcome>>(() =>
      Promise.resolve({ status: "restored", statements: 2 }),
    ),
  };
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
        backups,
        ...change,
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
        useSheet: unused,
        setClientId: () => false,
        ...actions,
      }}
    />,
    host,
  );
  await settle();
  row().querySelector<HTMLElement>("summary, button")?.click();
  await settle();
  return actions;
}
const row = (): HTMLElement => {
  const found = host.querySelector<HTMLElement>(".account-backups");
  if (found === null) throw new Error("There is no Backups row.");
  return found;
};
async function pick(label: string, value: string): Promise<void> {
  const field = [...row().querySelectorAll("label")].find((entry) => entry.textContent.includes(label));
  const list = document.getElementById(field?.htmlFor ?? "");
  if (!(list instanceof HTMLSelectElement)) throw new Error(`There is no list called ${label}.`);
  list.value = value;
  list.dispatchEvent(new Event("change", { bubbles: true }));
  await settle();
}

describe("the Backups row", () => {
  it("restores the backup that was chosen, once the person agreed to that one", async () => {
    const actions = await open(KEPT);
    expect(row().textContent).not.toContain("Restore this backup");
    await pick("Go back to", "new");
    await press(host, "Restore this backup");
    expect(offers(row())).toContain("Yes, replace it");
    await pick("Go back to", "old");
    expect(offers(row())).not.toContain("Yes, replace it");
    expect(actions.restoreBackup).not.toHaveBeenCalled();
    await press(host, "Restore this backup");
    await press(host, "Yes, replace it");
    expect(actions.restoreBackup.mock.calls).toEqual([["old"]]);
    await expect.poll(() => host.textContent).toContain("Your backup was restored");
  });

  it("goes back to the choice Google holds when a new one was not saved, and says so", async () => {
    const actions = await open(KEPT);
    await pick("Keep", "4");
    expect(actions.chooseBackups.mock.calls).toEqual([[{ every: "week", keep: 4 }]]);
    await expect.poll(() => row().textContent).toContain("Your choice was not saved");
    const lists = [...row().querySelectorAll("select")];
    expect(lists.map((list) => list.value)).toEqual(["", "week", "8"]);
  });

  it("shows that a backup is missing, with the way to make it", async () => {
    const actions = await open({ ...KEPT, problem: "unreachable" });
    expect(row().textContent).toContain("To do");
    expect(row().textContent).toContain("Google could not be reached.");
    await press(host, "Back up now");
    expect(actions.backUp).toHaveBeenCalledOnce();
    await expect.poll(() => row().textContent).toContain("Your backup is ready");
  });

  it("is there for a sheet that cannot be used, and says how backups begin when there are none", async () => {
    const actions = await open(KEPT, { sheet: "damaged" });
    expect(actions.checkBackups).toHaveBeenCalled();
    expect(host.textContent).toContain("You can go back to a backup");
    render(null, host);
    await open({ status: "none" });
    expect(row().querySelector("select")).toBeNull();
    expect(row().textContent).toContain("Organize your data");
  });
});
