// Local browser harness: all records, workbook IDs and provider responses are synthetic.
import { h, render } from "preact";
import { FakeGoogle } from "../../../src/adapters/google/synthetic/fake-google";
import { createImportDraftStore } from "../../../src/adapters/browser/storage/import-draft-store";
import { createLedgerCache } from "../../../src/adapters/browser/storage/ledger-cache";
import { buildManualSheet } from "../../../src/adapters/fideuram/fideuram-manual-sheet";
import { presentStatement } from "../../../src/adapters/fideuram/fideuram-presentation";
import { parseIsoDate } from "../../../src/core/values/iso-date";
import { toEuroCents, ZERO_CENTS } from "../../../src/core/values/money";
import { Session } from "../../../src/interfaces/web/app/session/session";
import { interpretStatement } from "../../../src/interfaces/web/app/session/interpret-statement";
import { ImportView } from "../../../src/interfaces/web/features/import/import-view";
import { PrivacyProvider } from "../../../src/interfaces/web/presentation/privacy/privacy";
import { showSetupError, syntheticRoot } from "../browser-harness";

const google = new FakeGoogle();
let sequence = 0;
/** A new session on the same spreadsheet and the same device, as after closing the app. */
const createSession = (): Session =>
  new Session({
    clientId: "synthetic-client",
    allowDenseWrites: true,
    interpret: interpretStatement,
    present: presentStatement,
    signIn: google.signIn,
    rest: google.client,
    cache: createLedgerCache(() => window.localStorage, "synthetic-browser-copy"),
    importDrafts: createImportDraftStore(() => window.localStorage, "synthetic-browser-draft"),
    now: () => 1_700_000_000_000,
    newId: () => `synthetic-${String(++sequence)}`,
  });
let session = createSession();

async function open(): Promise<void> {
  const root = syntheticRoot();
  render(null, root);
  session = createSession();
  await session.connect();
  await session.idle();
  const draw = (): void => {
    const { ledger, workbook } = session.state;
    render(
      h(PrivacyProvider, {
        hidden: false,
        children: h(ImportView, {
          prepare: () => Promise.resolve({ status: "unreadable-file" as const, message: "Synthetic manual test" }),
          buildSheet: buildManualSheet,
          ledger,
          createRevision: () => "synthetic-preview",
          onRecord: draw,
          save: session.save,
          drafts: session.importDrafts,
          workbookId: workbook?.id,
        }),
      }),
      root,
    );
  };
  draw();
}

async function start(): Promise<void> {
  await session.connect();
  const value = toEuroCents(100_000);
  const date = parseIsoDate("2026-01-31");
  if (value === null || date === null) throw new Error("Invalid synthetic setup");
  const isin = "US0378331005";
  const saved = await session.save.record(
    {
      date,
      statement: { funds: [{ isin, name: "Synthetic Fund A", marketValue: value }], fundsSubtotal: value },
      commands: [
        { isin, action: "Start", moneyIn: ZERO_CENTS, moneyOut: ZERO_CENTS, openingNetInvested: value, comment: "" },
      ],
    },
    session.save.newCommandId(),
    session.state.ledger.revision,
  );
  if (saved.status !== "recorded") throw new Error("Synthetic initial save failed");
  await session.idle();
  Object.assign(window, {
    syntheticHistory: {
      dates: () => session.state.ledger.snapshots.map((snapshot) => snapshot.date),
      values: () =>
        session.state.ledger.snapshots.map((snapshot) =>
          Object.values(snapshot.holdings).map(({ value: cents }) => cents),
        ),
      kept: () => window.localStorage.getItem("synthetic-browser-draft") !== null,
      reopen: open,
      loseNextAnswer: async () => {
        await session.idle();
        google.faults.push({ match: /:batchUpdate$/u, network: true, applyFirst: true });
      },
    },
  });
  await open();
}
void start().catch(showSetupError);
