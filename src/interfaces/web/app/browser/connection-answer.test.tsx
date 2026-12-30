// First, as in the app: it changes how fields report what is typed.
import { Suspense } from "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import type { SessionState } from "../../../../applications/session/session-model";
import { oneMonth } from "../../../../../tests/fixtures/saves/outcomes";
import { press, settle } from "../../../../../tests/fixtures/saves/screen";
import { EMPTY_LEDGER } from "../../../../core/portfolio/ledger";
import "../../shared/tokens.css";
import type { CheckpointSessionState } from "../session/checkpoint/checkpoint-session-core";
import type { ExpenseSessionState } from "../session/expense/expense-session-core";
import type { Session } from "../session/session";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const CONNECTED: SessionState = {
  mode: "online",
  connection: "connected",
  ledger: oneMonth(),
  workbook: { id: "synthetic-workbook", url: "https://example.test/synthetic" },
  syncedAt: 1_700_000_000_000,
  sheet: "ok",
  trailingRows: 0,
};
const SIGNED_OUT: SessionState = { ...CONNECTED, mode: "signed-out", ledger: EMPTY_LEDGER, workbook: null };

it("says that the device was forgotten, though forgetting replaces the view, and says it of no other spreadsheet", async () => {
  const { ConnectionRoute } = await import("../app-connection-route");
  const session = {
    state: CONNECTED,
    checkBackups: () => Promise.resolve(),
    checkPrices: () => Promise.resolve(),
    chooseBackups: () => Promise.resolve(true),
    backUp: () => Promise.resolve({ status: "superseded" }),
    restoreBackup: () => Promise.resolve({ status: "superseded" }),
    useSheet: () => Promise.resolve({ status: "superseded" }),
    checkFolder: () => Promise.resolve(),
    forget: () => {
      show(SIGNED_OUT);
    },
  };
  function show(state: SessionState): void {
    session.state = state;
    render(
      <Suspense fallback={null}>
        <ConnectionRoute
          data={state}
          expenseData={{ days: [], commands: [], conflicts: [] } as unknown as ExpenseSessionState}
          checkpointData={{ active: [], preserved: [] } as unknown as CheckpointSessionState}
          clientConfigured
          setClientId={() => undefined}
          setExpenseLocked={() => undefined}
          session={session as unknown as Session}
          demo={{ open: null, start: () => Promise.resolve(false), leave: () => undefined, settle: () => undefined }}
        />
      </Suspense>,
      host,
    );
  }
  show(CONNECTED);
  await expect.poll(() => host.textContent, { timeout: 10_000 }).toContain("Forget this device");
  await press(host, "Forget this device");
  // Past the time in which a second press counts as stray.
  await new Promise((done) => setTimeout(done, 550));
  await press(host, "Yes, forget this device");
  await expect.poll(() => host.querySelector("h3, h2 ~ .presence h3")?.textContent).toBe("This device was forgotten");
  show({ ...CONNECTED, workbook: { id: "another-workbook", url: "https://example.test/another" } });
  // It leaves with its motion, and nothing in it can be used meanwhile.
  await settle();
  const leaving = [...host.querySelectorAll("h3")].find((each) => each.textContent === "This device was forgotten");
  expect(leaving === undefined || leaving.closest("[inert]") !== null).toBe(true);
  await expect.poll(() => host.textContent).not.toContain("This device was forgotten");
});
