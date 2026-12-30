import { createAccountHintStore } from "../../../../adapters/browser/connection/connection-memory";
import { createGoogleSessionStore } from "../../../../adapters/browser/connection/google-session";
import { createCheckpointStore } from "../../../../adapters/browser/storage/checkpoint-store";
import { createExpenseCache } from "../../../../adapters/browser/storage/expense-cache";
import { type KeyValueStore, createLedgerCache } from "../../../../adapters/browser/storage/ledger-cache";
import { createImportDraftStore, createTypedDraftStore } from "../../../../adapters/browser/storage/import-draft-store";
import { createRevisionPendingStore } from "../../../../adapters/browser/storage/revision-pending";
import { buildManualSheet } from "../../../../adapters/fideuram/fideuram-manual-sheet";
import { presentStatement } from "../../../../adapters/fideuram/fideuram-presentation";
import { BufferedRowSheet } from "../../../../adapters/google/ledger/buffered-row-sheet";
import { DenseStore } from "../../../../adapters/google/ledger/dense-store";
import { statementTabTitle } from "../../../../adapters/google/direct-ledger";
import { LEDGER_TAB } from "../../../../adapters/google/sheets-layout";
import { FakeGoogle } from "../../../../adapters/google/synthetic/fake-google";
import { DRIVE_FOLDER, FOLDER_TAG } from "../../../../adapters/google/synthetic/fake-google-model";
import { addBankTabs } from "../../../../adapters/google/synthetic/older-sheet";
import { commitStatement } from "../../../../applications/ledger/ledger-service";
import { encodeExpenseBackup } from "../../../../core/expenses/expense-history";
import { EMPTY_LEDGER } from "../../../../core/portfolio/ledger";
import { interpretStatement } from "../session/interpret-statement";
import { deviceToday } from "../session/local-date";
import { Session } from "../session/session";
import { demoPrices } from "./demo-prices";
import { demoCheckpoints } from "./demo-checkpoints";
import { demoExpenses } from "./demo-expenses";
import { demoPortfolio, demoStatements, demoUnits } from "./demo-portfolio";
import type { DemoSituation } from "./demo-situations";

/** Long enough to see what the app says while it waits, as with the real Google. */
const NATURAL_DELAYS = { answer: 60, signIn: 700 };

const wait = (milliseconds: number): Promise<void> => new Promise((done) => setTimeout(done, milliseconds));

/** A device of its own, held in memory: it is gone when demo mode ends, and it cannot meet what this browser keeps. */
function memoryDevice(): KeyValueStore {
  const held = new Map<string, string>();
  return {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => {
      held.set(key, value);
    },
    removeItem: (key) => {
      held.delete(key);
    },
  };
}

/** Whether the made-up Google answers at once (while its history is prepared), as a person would see it, or not at all. */
interface Line {
  readonly delays: typeof NATURAL_DELAYS;
  pace: "instant" | "natural" | "cut";
}

function sessionOn(google: FakeGoogle, device: KeyValueStore, line: Line): Session {
  const open = (): KeyValueStore => device;
  return new Session({
    clientId: "demo",
    allowDenseWrites: true,
    interpret: interpretStatement,
    present: presentStatement,
    signIn: async () => {
      if (line.pace !== "instant") await wait(line.delays.signIn);
      return google.signIn();
    },
    rest: async (request) => {
      if (line.pace !== "instant") await wait(line.delays.answer);
      if (line.pace === "cut") throw new Error("The demo's Google cannot be reached.");
      return google.client(request);
    },
    googleSession: createGoogleSessionStore(open),
    accountHint: createAccountHintStore(open),
    cache: createLedgerCache(open),
    revisionPending: createRevisionPendingStore(open),
    importDrafts: createImportDraftStore(open),
    typedDrafts: createTypedDraftStore(open),
    checkpointStore: createCheckpointStore(open, "demo."),
    checkpointLock: { run: async (work) => ({ status: "held", value: await work() }) },
    expenseCache: createExpenseCache(open),
    priceDelays: [0],
    now: () => Date.now(),
    newId: () => crypto.randomUUID(),
  });
}

/**
 * Puts the sample history in the spreadsheet as the app would have saved it, statement by statement. Each call goes on to
 * leave `behind` statements for later.
 */
function statementRecorder(google: FakeGoogle, workbookId: string): (behind: number) => void {
  const tab = google.tab(workbookId, LEDGER_TAB);
  if (tab === undefined) throw new Error("The demo spreadsheet has no records tab.");
  const sheet = new BufferedRowSheet([]);
  const store = new DenseStore(sheet);
  const units = new Map(demoUnits("typical").map((entry) => [entry.date, entry]));
  const statements = demoStatements("typical");
  let revision = EMPTY_LEDGER.revision;
  let next = 0;
  let written = 0;
  const record = ({ date, statement, commands }: (typeof statements)[number], index: number): void => {
    const known = units.get(date);
    const funds = statement.funds.map((fund) => {
      const shares = known?.units[fund.isin];
      const cost = known?.costs?.[fund.isin];
      return {
        ...fund,
        ...(shares === undefined ? {} : { shares }),
        ...(cost === undefined ? {} : { cost }),
      };
    });
    const outcome = commitStatement(
      { store, withLock: (action) => action(), newRevision: () => `demo-${String(index + 1)}` },
      {
        commandId: `demo-command-${String(index + 1)}`,
        expectedRevision: revision,
        date,
        statement,
        commands,
        source: { sheetName: statementTabTitle(date), sheet: buildManualSheet(funds) },
      },
      "valuation-date",
    );
    if (outcome.status !== "committed") throw new Error(`The demo history was refused: ${outcome.status}`);
    revision = outcome.revision;
  };
  return (behind) => {
    for (; next < statements.length - behind; next++) {
      const statement = statements[next];
      if (statement !== undefined) record(statement, next);
    }
    const added = sheet.pending.slice(written);
    written = sheet.pending.length;
    tab.rows.push(...added.map((row) => [row.revision, row.type, row.payload, row.checksum]));
    tab.rowCount = Math.max(tab.rowCount, tab.rows.length);
  };
}

/** The days the demo's account was used before: how many statements were still to come, and how long ago it was. */
const VISITS = [
  { behind: 2, daysAgo: 15 },
  { behind: 1, daysAgo: 8 },
  { behind: 0, daysAgo: 1 },
] as const;

/** Expenses and checkpoints go in through the session, as a person's would. */
async function recordTheRest(session: Session): Promise<void> {
  const commands = demoExpenses(deviceToday(Date.now())).map((day) => ({
    id: day.revision,
    date: day.date,
    amounts: day.amounts,
    expectedRevision: null,
  }));
  await session.expenses.refresh();
  const restored = await session.expenses.restoreBackup(encodeExpenseBackup(commands));
  if (restored.status !== "saved") throw new Error(`The demo expenses were refused: ${restored.status}`);
  for (const { date, cents, note } of demoCheckpoints(demoPortfolio("typical")))
    await session.checkpoints.add({ date, cents, note });
}

function arrangeFolders(google: FakeGoogle, workbookId: string, situation: DemoSituation): void {
  const file = google.files.get(workbookId);
  if (file === undefined || (situation !== "older" && situation !== "folders")) return;
  delete file.parents;
  // A sheet from before the folder has no archive and no backups either.
  const later = new Set(["statements-v1", "backups-v1", "backup-v1"]);
  for (const other of [...google.files.values()])
    if (later.has(other.appProperties["foliodash"] ?? "")) google.files.delete(other.id);
  if (situation === "older") {
    for (const folder of google.folders()) google.files.delete(folder.id);
    return;
  }
  const second = { id: "folder-second", name: "FolioDash", appProperties: { ...FOLDER_TAG } };
  google.files.set(second.id, { ...second, mimeType: DRIVE_FOLDER, trashed: false, createdTime: 90_000 });
}

/**
 * Opens demo mode: the app's own session, on a made-up Google account that lives in this window's memory. It is handed no
 * way to reach the network or this browser's storage, so nothing done here can touch a person's sheet or saved copy.
 * With a `priceKey` it opens with market prices on; a new account and one Google cannot reach have no place to keep a key.
 */
export async function openDemoAccount(
  situation: DemoSituation,
  delays = NATURAL_DELAYS,
  priceKey?: string,
): Promise<Session> {
  const google = new FakeGoogle();
  google.imports = (formula) => demoPrices(formula, Date.now());
  const line: Line = { delays, pace: "instant" };
  const device = memoryDevice();
  if (situation === "new") {
    line.pace = "natural";
    return sessionOn(google, device, line);
  }
  const first = sessionOn(google, device, line);
  const connected = await first.connect();
  const workbookId = first.state.workbook?.id;
  if (connected.status !== "connected" || workbookId === undefined)
    throw new Error("The demo account could not be opened.");
  const record = statementRecorder(google, workbookId);
  // Two weeks of use, with a backup in each: the newest statements were not there yet in the older ones. Only the start that
  // shows them takes the time to make them.
  const visits = situation === "settled" ? VISITS : VISITS.slice(-1);
  for (const [index, { behind, daysAgo }] of visits.entries()) {
    google.now = () => Date.now() - daysAgo * 86_400_000;
    record(behind);
    if (index === 0 || behind === 0) await first.refresh();
    if (index === 0) await recordTheRest(first);
    if (visits.length > 1) await first.backUp();
  }
  google.now = () => Date.now();
  await first.tidySheet();
  await first.idle();
  arrangeFolders(google, workbookId, situation);
  if (situation === "older") await addBankTabs(google, workbookId, presentStatement);

  // Reopened as on another day, so nothing the preparation learned is remembered.
  const session = sessionOn(google, device, line);
  if (situation === "offline") line.pace = "cut";
  await session.refresh();
  if (priceKey !== undefined && situation !== "offline") {
    await session.addPriceKey(priceKey);
    // The first price answers the key. The page opens once the other funds have theirs too.
    await session.idle();
  }
  if (situation !== "offline") line.pace = "natural";
  return session;
}
