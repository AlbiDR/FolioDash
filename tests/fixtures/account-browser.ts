// Local browser harness: all records, workbook IDs and provider responses are synthetic.
import { h, render } from "preact";
import { FakeGoogle } from "../../src/adapters/google/synthetic/fake-google";
import { createLedgerCache } from "../../src/adapters/browser/storage/ledger-cache";
import { createRevisionPendingStore } from "../../src/adapters/browser/storage/revision-pending";
import { buildManualSheet } from "../../src/adapters/fideuram/fideuram-manual-sheet";
import { presentStatement } from "../../src/adapters/fideuram/fideuram-presentation";
import { parseIsoDate } from "../../src/core/values/iso-date";
import { toEuroCents, ZERO_CENTS } from "../../src/core/values/money";
import { Session } from "../../src/interfaces/web/app/session/session";
import { interpretStatement } from "../../src/interfaces/web/app/session/interpret-statement";
import { useSession } from "../../src/interfaces/web/app/session/use-session";
import { AccountView } from "../../src/interfaces/web/features/account/account-view";
import { PrivacyProvider } from "../../src/interfaces/web/presentation/privacy/privacy";
import { DRIVE_FOLDER, FOLDER_TAG } from "../../src/adapters/google/synthetic/fake-google-model";
import { LEDGER_TAB } from "../../src/adapters/google/sheets-layout";
import { syntheticRoot } from "./browser-harness";

const google = new FakeGoogle();
let sequence = 0;
const session = new Session({
  clientId: "synthetic-client",
  interpret: interpretStatement,
  present: presentStatement,
  signIn: google.signIn,
  rest: google.client,
  cache: createLedgerCache(() => window.localStorage, "synthetic-account-copy"),
  revisionPending: createRevisionPendingStore(() => window.localStorage, "synthetic-account-pending."),
  now: () => 1_700_000_000_000,
  newId: () => `synthetic-${String(++sequence)}`,
  // One immediate read-back: the synthetic Google applies a batch before answering, never later.
  organizationConfirmDelays: [0],
});

function Harness() {
  const state = useSession(session);
  return h(PrivacyProvider, {
    hidden: false,
    children: h(AccountView, {
      state,
      now: 1_700_000_000_000,
      clientConfigured: true,
      expenseCommands: 0,
      revisionSave: session.save,
      actions: {
        connect: () => session.connect(),
        refresh: () => session.refresh(),
        reconnect: (options) => session.reconnect(options),
        restore: () => session.restoreFromDevice(),
        verify: () => session.verifyHistory(),
        tidy: (options) => session.tidySheet(options),
        checkBackups: () => session.checkBackups(),
        chooseBackups: (settings) => session.chooseBackups(settings),
        backUp: () => session.backUp(),
        restoreBackup: (id) => session.restoreBackup(id),
        useSheet: (id) => session.useSheet(id),
        checkFolder: () => session.checkFolder(),
        placeInFolder: (chosen) => session.placeInFolder(chosen),
        checkPrices: () => session.checkPrices(),
        addPriceKey: (key) => session.addPriceKey(key),
        removePriceKey: () => session.removePriceKey(),
        forget: () => {
          session.forget();
        },
        setClientId: () => true,
      },
    }),
  });
}

const root = syntheticRoot();
render(h(Harness, {}), root);
Object.assign(window, {
  syntheticAccount: {
    /** A manually entered statement saved through the real save path, so there is history to check and restore. */
    addStatement: async () => {
      const value = toEuroCents(100_000);
      const date = parseIsoDate("2026-01-31");
      if (value === null || date === null) throw new Error("Invalid synthetic setup");
      const isin = "US0378331005";
      const saved = await session.save.record(
        {
          date,
          statement: {
            funds: [{ isin, name: "Synthetic Fund A", marketValue: value }],
            fundsSubtotal: value,
          },
          commands: [
            {
              isin,
              action: "Start",
              moneyIn: ZERO_CENTS,
              moneyOut: ZERO_CENTS,
              openingNetInvested: value,
              comment: "",
            },
          ],
        },
        session.save.newCommandId(),
        session.state.ledger.revision,
      );
      await session.idle();
      return saved.status;
    },
    /** The next month, with the bank statement it came from, so there is something to archive. */
    addMonthWithStatement: async () => {
      const value = toEuroCents(110_000);
      const date = parseIsoDate("2026-02-28");
      if (value === null || date === null) throw new Error("Invalid synthetic setup");
      const funds = [{ isin: "US0378331005", name: "Synthetic Fund A", marketValue: value }];
      const saved = await session.save.record(
        {
          date,
          statement: { funds, fundsSubtotal: value },
          commands: [
            {
              isin: "US0378331005",
              action: "Keep",
              moneyIn: ZERO_CENTS,
              moneyOut: ZERO_CENTS,
              comment: "",
            },
          ],
          source: { sheetName: "Synthetic", sheet: buildManualSheet(funds) },
        },
        session.save.newCommandId(),
        session.state.ledger.revision,
      );
      await session.idle();
      return saved.status;
    },
    /** The person or somebody else broke a record of the open sheet by hand. */
    damageRecords: () => {
      const row = google.tab(session.state.workbook?.id ?? "", LEDGER_TAB)?.rows[1];
      if (row !== undefined) row[3] = "broken";
    },
    backups: () => (session.state.backups?.status === "kept" ? session.state.backups.backups.length : 0),
    archives: () =>
      [...google.files.values()].filter((file) => file.appProperties["foliodash"] === "statements-v1").length,
    statements: () => session.state.ledger.snapshots.length,
    mode: () => session.state.mode,
    sheet: () => session.state.sheet,
    refuseNextRead: () => {
      google.faults.push({ match: /^GET /u, status: 401 });
    },
    loseNextRead: () => {
      google.faults.push({ match: /^GET /u, network: true });
    },
    loseNextWrite: () => {
      google.faults.push({ match: /:batchUpdate$/u, network: true });
    },
    /** The next sheet stays outside the folder, like one from before the folder existed. */
    refuseNextFolder: () => {
      google.faults.push({ match: /^POST \/drive\/v3\/files$/u, status: 403 });
    },
    inFolder: () => session.state.folder?.status === "inside",
    folders: () => google.folders().length,
    /** Someone takes the sheet out of its folder and a second tagged folder appears. */
    scatterFolders: () => {
      const id = session.state.workbook?.id;
      const file = id === undefined ? undefined : google.files.get(id);
      if (file !== undefined) delete file.parents;
      const second = {
        id: "folder-second",
        name: "FolioDash",
        appProperties: { ...FOLDER_TAG },
      };
      google.files.set(second.id, {
        ...second,
        mimeType: DRIVE_FOLDER,
        trashed: false,
        createdTime: 90_000,
      });
    },
    /** The Google workbook vanishes while this device keeps its copy. */
    deleteWorkbook: () => {
      const id = session.state.workbook?.id;
      if (id !== undefined) google.deleteWorkbook(id);
    },
    /** What Google itself holds, independent of what this device remembers. */
    googleWorkbooks: () => google.workbooks.size,
    workbookExists: () => {
      const id = session.state.workbook?.id;
      return id !== undefined && google.workbooks.has(id);
    },
  },
});
