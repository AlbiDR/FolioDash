// Production import and account controls with an isolated, synthetic Google transport.
import { h, render } from "preact";
import { readAllDirect } from "../../../src/adapters/google/direct-ledger";
import { buildManualSheet } from "../../../src/adapters/fideuram/fideuram-manual-sheet";
import { presentStatement } from "../../../src/adapters/fideuram/fideuram-presentation";
import { createLedgerCache } from "../../../src/adapters/browser/storage/ledger-cache";
import { canonicalJson } from "../../../src/core/integrity/canonical-json";
import { fromSpreadsheetSerial, parseIsoDate, toSpreadsheetSerial } from "../../../src/core/values/iso-date";
import { ZERO_CENTS } from "../../../src/core/values/money";
import { interpretStatement } from "../../../src/interfaces/web/app/session/interpret-statement";
import { prepareImport } from "../../../src/interfaces/web/app/session/import-preparer";
import { overviewFromLedger } from "../../../src/interfaces/web/app/session/overview-from-ledger";
import { Session } from "../../../src/interfaces/web/app/session/session";
import { useSession } from "../../../src/interfaces/web/app/session/use-session";
import { AccountView } from "../../../src/interfaces/web/features/account/account-view";
import { ImportView } from "../../../src/interfaces/web/features/import/import-view";
import { MonthsView } from "../../../src/interfaces/web/features/overview/months/months-view";
import { PrivacyProvider } from "../../../src/interfaces/web/presentation/privacy/privacy";
import { FakeGoogle } from "../../../src/adapters/google/synthetic/fake-google";
import { DRIVE_FOLDER } from "../../../src/adapters/google/synthetic/fake-google-model";
import { syntheticSheet } from "../synthetic-fideuram-sheet";
import { buildXlsx } from "../synthetic-xlsx";
import { showSetupError, syntheticRoot } from "../browser-harness";

const google = new FakeGoogle();
const cache = createLedgerCache(() => window.localStorage, "foliodash.synthetic-dense-browser.ledger");
const now = () => 1_800_000_000_000;
const root = syntheticRoot();
// Three years that end before any day the audit runs on (the import refuses a statement dated after today), and hold
// the leap day of 2024.
const start = parseIsoDate("2023-01-01");
if (start === null) throw new Error("Missing synthetic starting date.");
const startSerial = toSpreadsheetSerial(start);
let session = makeSession(true);
let original = "";

function makeSession(allowDenseWrites: boolean): Session {
  return new Session({
    clientId: "synthetic-dense-browser",
    allowDenseWrites,
    interpret: interpretStatement,
    present: presentStatement,
    signIn: google.signIn,
    rest: async (request) => {
      // Fetch yields between writes in the app. Give the rendered progress and CDP the same opportunity.
      if (request.body?.includes('"appendCells"') === true) await new Promise((done) => window.setTimeout(done, 0));
      return google.client(request);
    },
    cache,
    now,
    newId: () => crypto.randomUUID(),
    quietMilliseconds: 600_000,
  });
}

function Journey(props: { readonly session: Session; readonly view: "import" | "account" | "months" }) {
  const { session, view } = props;
  const state = useSession(session);
  if (view === "import")
    return h(PrivacyProvider, {
      hidden: false,
      children: h(ImportView, {
        prepare: prepareImport,
        buildSheet: buildManualSheet,
        ledger: state.ledger,
        createRevision: () => crypto.randomUUID(),
        save: session.save,
        workbookId: state.workbook?.id,
        ...(state.units === undefined ? {} : { units: state.units }),
        onRecord: () => undefined,
      }),
    });
  if (view === "months")
    return h(PrivacyProvider, {
      hidden: false,
      children: h(MonthsView, { model: overviewFromLedger(state.ledger, "recorded") }),
    });
  return h(PrivacyProvider, {
    hidden: false,
    children: h(AccountView, {
      state,
      now: now(),
      clientConfigured: true,
      build: "synthetic dense browser",
      revisionSave: session.save,
      actions: {
        connect: () => session.connect(),
        refresh: () => session.refresh(),
        reconnect: (options) => session.reconnect(options),
        restore: () => session.restoreFromDevice(),
        verify: () => session.verifyHistory(),
        tidy: (options) => session.tidySheet(options),
        forget: () => {
          session.forget();
        },
        checkBackups: () => Promise.resolve(),
        checkPrices: () => Promise.resolve(),
        addPriceKey: () => Promise.resolve({ status: "superseded" as const }),
        removePriceKey: () => Promise.resolve(false),
        chooseBackups: () => Promise.resolve(true),
        backUp: () => Promise.resolve({ status: "superseded" as const }),
        restoreBackup: () => Promise.resolve({ status: "superseded" as const }),
        useSheet: () => Promise.resolve({ status: "superseded" as const }),
        checkFolder: () => Promise.resolve(),
        placeInFolder: () => Promise.resolve({ status: "superseded" as const }),
        setClientId: () => false,
      },
    }),
  });
}

function show(view: "import" | "account" | "months"): void {
  render(h(Journey, { key: view, session, view }), root);
}

const xlsx = buildXlsx([{ name: "Fideuram", sheet: syntheticSheet() }]);
function day(index: number): string {
  const date = fromSpreadsheetSerial(startSerial + index, false);
  if (date === null) throw new Error("Invalid synthetic date.");
  return date;
}

function writes(): number {
  return google.batches.filter((batch) => batch.some((entry) => entry["appendCells"] !== undefined)).length;
}

function workbookId(): string {
  const id = session.state.workbook?.id;
  if (id === undefined) throw new Error("No connected synthetic workbook.");
  return id;
}

Object.assign(window, {
  denseAudit: {
    show,
    writes,
    async select(offset: number, count: number): Promise<void> {
      const input = document.querySelector<HTMLInputElement>("#statement-file, #history-more");
      if (input === null || input.disabled) throw new Error("The import control is unavailable.");
      const transfer = new DataTransfer();
      const bytes = new Uint8Array(await xlsx);
      for (let index = offset; index < offset + count; index++)
        transfer.items.add(new File([bytes], `Portfolio-${day(index)}.xlsx`, { lastModified: now() }));
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    async metrics() {
      const checked = await readAllDirect(google.client, google.token, workbookId(), true);
      if (checked.status !== "ok") throw new Error(checked.status);
      const state = checked.state;
      const copy = cache.load();
      const observed = state.snapshots;
      const model = overviewFromLedger(state, "recorded");
      return {
        observations: observed.length,
        allDates: observed.every((item, index) => item.date === day(index)),
        sources: checked.sources.length,
        monthly: model.months.length,
        leapMonth: model.months.find((month) => month.date === "2024-02-29")?.previousDate,
        exactDeviceCopy: canonicalJson(copy?.ledger) === canonicalJson(state),
      };
    },
    async missing(): Promise<void> {
      const missing = workbookId();
      const file = google.files.get(missing);
      if (file === undefined) throw new Error("No synthetic file to remove.");
      original = canonicalJson({ ...session.state.ledger, revision: "" });
      file.trashed = true;
      google.workbooks.delete(missing);
      session = makeSession(true);
      if (session.state.mode !== "device-copy" || session.state.ledger.snapshots.length !== 1096)
        throw new Error("The fresh session did not recover the complete local copy.");
      await session.refresh();
      if (session.state.sheet !== "missing") throw new Error("The missing workbook was not detected.");
      show("account");
    },
    fault(applyFirst: boolean): void {
      google.faults.push({ match: /:batchUpdate$/u, append: true, applyFirst, network: true });
    },
    recoveredExactly(): boolean {
      return canonicalJson({ ...session.state.ledger, revision: "" }) === original;
    },
    destinations(): number {
      return [...google.files.values()].filter((file) => !file.trashed && file.mimeType !== DRIVE_FOLDER).length;
    },
    async confirmGate(): Promise<boolean> {
      session = makeSession(false);
      const remote = await session.refresh();
      const before = writes();
      // Exercise the write boundary even if a stale page retains a reviewed request.
      const date = parseIsoDate("2026-01-01");
      if (date === null) throw new Error("Invalid follow-up date");
      const answer = await session.save.record(
        { date, statement: { funds: [], fundsSubtotal: ZERO_CENTS }, commands: [] },
        session.save.newCommandId(),
        session.state.ledger.revision,
      );
      return (
        remote.status === "connected" &&
        session.state.ledger.snapshots.length === 1096 &&
        session.save.cadence === "monthly" &&
        answer.status === "not-saved" &&
        writes() === before
      );
    },
  },
});

void session
  .connect()
  .then(async (outcome) => {
    if (outcome.status !== "connected") throw new Error(outcome.status);
    await session.idle();
    show("import");
  })
  .catch(showSetupError);
