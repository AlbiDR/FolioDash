import type { DirectDeps } from "../../../src/adapters/google/direct-ledger";
import {
  attachDirect,
  backfillDirect,
  commitDirect,
  fenceRevisionDirect,
  readDirect,
  recoverRevisionDirect,
  restoreDirect,
  reviseDirect,
} from "../../../src/adapters/google/direct-ledger";
import type { RestClient, RestRequest } from "../../../src/adapters/google/rest";
import { LEDGER_TAB } from "../../../src/adapters/google/sheets-layout";
import type { FakeGoogle } from "../../../src/adapters/google/synthetic/fake-google";
import { newTab } from "../../../src/adapters/google/synthetic/fake-google-model";
import { date, first, keep, readyWorkbook, second, setup, start, statement } from "./direct-ledger-support";

/** The three kinds of request one guarded write is made of. */
export type Kind = "rows" | "tabs" | "append";

/** What happens at one request, named by its kind and its turn since the write began, such as `rows2`. */
export interface Step {
  /** Something another person or device does just before Google handles this request. */
  readonly before?: (world: WriteWorld) => void | Promise<void>;
  /** The status Google answers with, or `lost` when no answer arrives. Without one, Google answers as usual. */
  readonly reply?: number | "lost";
  /** Google applied the request before the answer went wrong. */
  readonly applied?: boolean;
}
export type Steps = Readonly<Partial<Record<`${Kind}${number}`, Step>>>;

interface WriteWorld {
  readonly google: FakeGoogle;
  readonly workbookId: string;
}

type Send = (deps: DirectDeps) => Promise<{ readonly status: string } | string>;
interface Prepared extends WriteWorld {
  readonly deps: DirectDeps;
  readonly send: Send;
}

export function kindOf(request: RestRequest): Kind {
  if (request.method === "POST") return "append";
  return request.url.includes("/values/") ? "rows" : "tabs";
}

const source = {
  sheetName: "Synthetic",
  sheet: { date1904: false, rows: [[{ kind: "text" as const, text: "Synthetic" }]] },
};

/** A workbook holding two saved statements, monthly or dated. */
async function savedTwice(dated: boolean) {
  const { google, deps, token } = setup();
  const workbook = await readyWorkbook(google);
  const revisions: string[] = [];
  for (const request of [first(), second("revision-0001")]) {
    const saved = await commitDirect(deps, token, workbook.id, request, dated);
    if (saved.status !== "committed") throw new Error("The synthetic history could not be saved.");
    revisions.push(saved.revision);
  }
  const [opening = "", latest = ""] = revisions;
  return { google, deps, token, workbook, workbookId: workbook.id, opening, latest };
}

const third = (revision: string) => ({ ...second(revision, "command-third-0001"), date: date("2026-03-31") });

/** Every way the app writes to the ledger tab, ready to be sent once. */
export const WRITES: Readonly<Record<string, () => Promise<Prepared>>> = {
  record: async () => {
    const world = await savedTwice(false);
    return { ...world, send: (deps) => commitDirect(deps, world.token, world.workbookId, third(world.latest)) };
  },
  "dated record": async () => {
    const world = await savedTwice(true);
    return { ...world, send: (deps) => commitDirect(deps, world.token, world.workbookId, third(world.latest), true) };
  },
  attach: async () => {
    const world = await savedTwice(false);
    const items = [{ date: date("2026-01-31"), statement: statement(1000), commands: [start], source }];
    const request = { commandId: "attach-0001", expectedRevision: world.latest, items };
    return { ...world, send: (deps) => attachDirect(deps, world.token, world.workbookId, request) };
  },
  recover: async () => {
    const world = await savedTwice(false);
    const request = { commandId: "recover-0001", expectedRevision: world.latest, targetRevision: world.opening };
    return { ...world, send: (deps) => recoverRevisionDirect(deps, world.token, world.workbookId, request) };
  },
  backfill: async () => {
    const world = await savedTwice(false);
    const request = {
      commandId: "backfill-0001",
      expectedRevision: world.latest,
      earlier: [{ date: date("2025-12-31"), statement: statement(1000), commands: [start] }],
      boundary: [keep],
    };
    const interpret = () => ({ ok: false as const, message: "no bank sources" });
    return { ...world, send: (deps) => backfillDirect(deps, world.token, world.workbookId, request, interpret) };
  },
  revise: async () => {
    const world = await savedTwice(true);
    const change = { kind: "remove" as const, of: date("2026-02-28") };
    const request = { commandId: "revise-0001", expectedRevision: world.latest, change };
    return { ...world, send: (deps) => reviseDirect(deps, world.token, world.workbookId, request) };
  },
  fence: async () => {
    const world = await savedTwice(false);
    return {
      ...world,
      send: (deps) => fenceRevisionDirect(deps, world.token, world.workbookId, "lost-command", "a".repeat(64)),
    };
  },
  restore: () => restoring(false),
  "dated restore": () => restoring(true),
};

async function restoring(dated: boolean): Promise<Prepared> {
  const original = await savedTwice(dated);
  if (dated) {
    // A second statement in one month is what makes a history dated.
    const later = { ...third(original.latest), date: date("2026-03-30") };
    const saved = await commitDirect(original.deps, original.token, original.workbookId, later, true);
    if (saved.status !== "committed") throw new Error("The dated history could not be saved.");
    const again = { ...second(saved.revision, "command-fourth-001"), date: date("2026-03-31") };
    await commitDirect(original.deps, original.token, original.workbookId, again, true);
  }
  const copy = await readDirect(original.deps.rest, original.token, original.workbookId, true);
  if (copy.status !== "ok") throw new Error("The synthetic copy could not be read.");
  const { google, deps, token } = setup();
  const workbook = await readyWorkbook(google);
  return {
    google,
    deps,
    workbookId: workbook.id,
    send: (given) => restoreDirect(given, token, copy.state, workbook, true),
  };
}

/** Watches the client one write uses: its requests in order, and the longest chain of requests that waited for another. */
export function stepped(world: WriteWorld, steps: Steps) {
  const trace: string[] = [];
  const counts = { rows: 0, tabs: 0, append: 0 };
  let answered = 0;
  let waits = 0;
  const rest: RestClient = async (request) => {
    const kind = kindOf(request);
    const step = steps[`${kind}${String(++counts[kind])}` as keyof Steps];
    trace.push(kind);
    const depth = answered + 1;
    waits = Math.max(waits, depth);
    // Without an event the request is handled at once, so requests sent together are handled in the order they were sent.
    if (step?.before !== undefined) await step.before(world);
    try {
      if (step?.reply === undefined) return await world.google.client(request);
      if (step.applied === true) await world.google.client(request);
      if (step.reply === "lost") throw new Error("connection lost");
      return { status: step.reply, json: () => Promise.resolve({}) };
    } finally {
      // Every request of one round is on its way before the first of them is answered.
      await Promise.resolve();
      answered = Math.max(answered, depth);
    }
  };
  return { rest, trace, waits: () => waits };
}

/** Sends one write through the given steps and reports everything the person or the sheet could notice. */
export async function runWrite(name: string, steps: Steps, storeReceipt = true) {
  const prepare = WRITES[name];
  if (prepare === undefined) throw new Error(`Unknown write: ${name}`);
  const world = await prepare();
  const receipts: string[] = [];
  const before = allRows(world);
  const client = stepped(world, steps);
  const outcome = await world.send({
    ...world.deps,
    rest: client.rest,
    beforeRevisionWrite: (fingerprint) => {
      receipts.push(fingerprint);
      return storeReceipt;
    },
  });
  const sent = client.trace.filter((kind) => kind === "append").length;
  const after = allRows(world);
  return { outcome, receipts, sent, waits: client.waits(), trace: client.trace.join(" "), before, after };
}

/** The rows of every tab by its number, so a renamed tab is still the same tab. */
function allRows({ google, workbookId }: WriteWorld): Record<string, unknown[][]> {
  const tabs = [...(google.workbooks.get(workbookId)?.entries() ?? [])];
  return Object.fromEntries(
    tabs.map(([title, tab]) => [`${String(tab.id)} ${title}`, tab.rows.map((row) => [...row])]),
  );
}

const tabsOf = ({ google, workbookId }: WriteWorld) => {
  const tabs = google.workbooks.get(workbookId);
  const ledger = tabs?.get(LEDGER_TAB);
  if (tabs === undefined || ledger === undefined) throw new Error("The ledger tab is missing.");
  return { tabs, ledger };
};

/** What another person or device can do to the spreadsheet while a save is under way. */
export const MEANWHILE = {
  rowAdded: (world: WriteWorld): void => {
    tabsOf(world).ledger.rows.push(["x", "SNAPSHOT", "{}", "x"]);
  },
  rowDamaged: (world: WriteWorld): void => {
    const row = tabsOf(world).ledger.rows[1];
    if (row === undefined) tabsOf(world).ledger.rows.push(["x", "META", "{", "x"]);
    else row[2] = "changed without adding a row";
  },
  tabDeleted: (world: WriteWorld): void => {
    tabsOf(world).tabs.delete(LEDGER_TAB);
  },
  tabRenamed: (world: WriteWorld): void => {
    const { tabs, ledger } = tabsOf(world);
    tabs.delete(LEDGER_TAB);
    tabs.set("Renamed by hand", ledger);
  },
  /** The ledger tab is deleted and a copy with the same rows takes its name, under a new number. */
  tabReplaced: (world: WriteWorld): void => {
    const { tabs, ledger } = tabsOf(world);
    tabs.delete(LEDGER_TAB);
    const copy = newTab(world.google.nextTabId++, true, undefined);
    copy.rows = ledger.rows.map((row) => [...row]);
    tabs.set(LEDGER_TAB, copy);
  },
  /** The same swap, but the original stays in the spreadsheet under another name. */
  tabSwapped: (world: WriteWorld): void => {
    const { tabs, ledger } = tabsOf(world);
    MEANWHILE.tabReplaced(world);
    tabs.set("Renamed by hand", ledger);
  },
  otherDevice: async (world: WriteWorld): Promise<void> => {
    const { google, workbookId } = world;
    let ids = 0;
    const deps: DirectDeps = { rest: google.client, newRevision: () => `other-device-${String(++ids)}` };
    // It saves in the format the sheet already has, as a second device running the same version would.
    const monthly = await readDirect(google.client, google.token, workbookId);
    const read = await readDirect(google.client, google.token, workbookId, true);
    if (read.status !== "ok") throw new Error("The other device could not read the sheet.");
    const { revision, snapshots } = read.state;
    const request =
      snapshots.length === 0 ? first("", "other-device") : { ...third(revision), commandId: "other-device" };
    const saved = await commitDirect(deps, google.token, workbookId, request, monthly.status !== "ok");
    if (saved.status !== "committed") throw new Error(`The other device could not save: ${JSON.stringify(saved)}`);
  },
};
