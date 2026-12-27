import { canonicalJson } from "../../../core/integrity/canonical-json";
import { sha256Hex } from "../../../core/integrity/sha256";
import { asRecord } from "../../../core/values/record";
import { callRest, wroteNothing, type RestClient } from "../rest";
import { LEDGER_TAB } from "../sheets-layout";
import { SHEETS, quotedRange, valuesUrl } from "./sheets-api";
import { sheetLocation } from "./tabs";

/**
 * An append-only log in its own hidden tab of the person's spreadsheet: one command per row with a checksum, tagged
 * by developer metadata under the log's own key, and anchored on the ledger tab so a deleted records tab is reported,
 * never silently replaced by an empty log. The checkpoint and expense logs share this; their contents never mix.
 */
export interface AppendLog {
  /** The developer metadata key that owns both markers. */
  readonly key: string;
  /** The marker on the records tab. */
  readonly role: string;
  /** The records tab's title, numbered when a tab of that name already exists. */
  readonly title: string;
  /** Said when Google's description of the workbook cannot be read. */
  readonly unreachable: string;
  /** Said when the records rows cannot be read. */
  readonly unreadable: string;
}

const ANCHOR = "enabled-v1";
const HEADER = ["schema", "payload", "checksum"];
const MAX_PAYLOAD = 2048;

interface LogTab {
  readonly id: number;
  readonly title: string;
  readonly markers: readonly string[];
}

type Inspection =
  | { readonly status: "ok"; readonly tabs: readonly LogTab[] }
  | { readonly status: "unavailable"; readonly message: string };

export type LogRows =
  | { readonly status: "ok"; readonly payloads: readonly unknown[] }
  | { readonly status: "absent" }
  | { readonly status: "damaged" }
  | { readonly status: "unavailable"; readonly message: string };

/** Whether a structural or row write landed. `unknown` means the answer was lost and only a read can tell. */
export type LogWrite = "confirmed" | "not-written" | "unknown";

export type LogAppend =
  | { readonly status: LogWrite | "missing-tab" | "cancelled" }
  | { readonly status: "unavailable"; readonly message: string };

async function inspect(rest: RestClient, token: string, id: string, log: AppendLog): Promise<Inspection> {
  const answer = await callRest(rest, token, {
    method: "GET",
    url: `${SHEETS}/${encodeURIComponent(id)}?fields=${encodeURIComponent("sheets(properties(sheetId,title),developerMetadata)")}`,
  });
  if (!answer.ok) return { status: "unavailable", message: log.unreachable };
  const sheets = asRecord(answer.value)?.["sheets"];
  if (!Array.isArray(sheets))
    return { status: "unavailable", message: "Google returned an unrecognised workbook description." };
  const tabs: LogTab[] = [];
  for (const raw of sheets as unknown[]) {
    const item = asRecord(raw);
    const props = asRecord(item?.["properties"]);
    // Google can omit a scalar's default value (sheet ID zero) in responses.
    const sheetId = props === null ? undefined : (props["sheetId"] ?? 0);
    const title = props?.["title"];
    if (typeof sheetId !== "number" || typeof title !== "string")
      return { status: "unavailable", message: "Google returned an unrecognised sheet description." };
    const metadata = item?.["developerMetadata"];
    const markers = (Array.isArray(metadata) ? (metadata as unknown[]) : []).flatMap((entry): string[] => {
      const marker = asRecord(entry);
      return marker?.["metadataKey"] === log.key &&
        typeof marker["metadataValue"] === "string" &&
        sheetLocation(marker["location"], sheetId)
        ? [marker["metadataValue"]]
        : [];
    });
    tabs.push({ id: sheetId, title, markers });
  }
  return { status: "ok", tabs };
}

function row(payload: unknown): string[] {
  const text = canonicalJson(payload);
  return ["1", text, sha256Hex(text)];
}

/** The rows of the tab with this title, checked one by one. It never rejects: `callRest` turns every failure into a result. */
async function readRows(rest: RestClient, token: string, id: string, title: string, log: AppendLog): Promise<LogRows> {
  const damaged = { status: "damaged" } as const;
  const answer = await callRest(rest, token, {
    method: "GET",
    url: valuesUrl(id, quotedRange(title, "A:C"), "read"),
  });
  if (!answer.ok) return { status: "unavailable", message: log.unreadable };
  const values = asRecord(answer.value)?.["values"];
  if (!Array.isArray(values) || !Array.isArray(values[0]) || values[0].join("|") !== HEADER.join("|")) return damaged;
  const payloads: unknown[] = [];
  for (const raw of values.slice(1) as unknown[]) {
    if (
      !Array.isArray(raw) ||
      raw.length !== 3 ||
      raw[0] !== "1" ||
      typeof raw[1] !== "string" ||
      raw[1].length > MAX_PAYLOAD ||
      raw[2] !== sha256Hex(raw[1])
    )
      return damaged;
    try {
      payloads.push(JSON.parse(raw[1]) as unknown);
    } catch {
      return damaged;
    }
  }
  return { status: "ok", payloads };
}

/**
 * Read-only discovery and a checksum-verified read of every payload. An anchor without its records tab, an unknown
 * marker or a damaged row is `damaged`; nothing is reset or recreated. `expectedInitialized` makes a vanished log
 * damaged rather than absent.
 *
 * A log known to exist has its rows asked for beside the description, under its usual title, so one wait does for both.
 * The markers still decide which tab holds the records: those rows count only when the description names exactly that
 * tab and every row passes. Anything else is read again after the description, so only that later read can report a
 * failure or damage. Neither request starts before this call, so nothing read here is older than the question.
 */
export async function readLog(
  rest: RestClient,
  token: string,
  id: string,
  log: AppendLog,
  expectedInitialized = false,
): Promise<LogRows> {
  const describing = inspect(rest, token, id, log);
  const early = expectedInitialized ? readRows(rest, token, id, log.title, log) : null;
  const found = await describing;
  if (found.status !== "ok") return found;
  const records = found.tabs.filter((tab) => tab.markers.includes(log.role));
  const anchors = found.tabs.filter((tab) => tab.markers.includes(ANCHOR));
  const damaged = { status: "damaged" } as const;
  if (found.tabs.some((tab) => tab.markers.some((marker) => marker !== log.role && marker !== ANCHOR))) return damaged;
  if (records.length === 0 && anchors.length === 0) return expectedInitialized ? damaged : { status: "absent" };
  const tab = records[0];
  const anchor = anchors[0];
  if (
    records.length !== 1 ||
    anchors.length !== 1 ||
    tab === undefined ||
    anchor === undefined ||
    tab.markers.length !== 1 ||
    anchor.markers.length !== 1 ||
    tab.id === anchor.id ||
    anchor.title !== LEDGER_TAB
  )
    return damaged;
  if (early !== null && tab.title === log.title) {
    const rows = await early;
    if (rows.status === "ok") return rows;
  }
  return readRows(rest, token, id, tab.title, log);
}

/**
 * Adds the records tab, both ownership markers, the header and any first payloads in one atomic batch. It only ever
 * runs on a workbook with no markers of this log, so it never clears or replaces existing history.
 */
export async function initializeLog(
  rest: RestClient,
  token: string,
  id: string,
  log: AppendLog,
  payloads: readonly unknown[] = [],
): Promise<LogWrite> {
  const found = await inspect(rest, token, id, log);
  if (found.status !== "ok") return "not-written";
  if (found.tabs.some((tab) => tab.markers.length > 0)) return "not-written";
  const ledger = found.tabs.find((tab) => tab.title === LEDGER_TAB);
  if (ledger === undefined) return "not-written";
  const sheetId = Math.max(...found.tabs.map((tab) => tab.id), 0) + 1;
  const names = new Set(found.tabs.map((tab) => tab.title));
  let title = log.title;
  for (let suffix = 2; names.has(title); suffix++) title = `${log.title} (${String(suffix)})`;
  const metadata = (sheet: number, role: string): unknown => ({
    createDeveloperMetadata: {
      developerMetadata: {
        metadataKey: log.key,
        metadataValue: role,
        location: { sheetId: sheet },
        visibility: "DOCUMENT",
      },
    },
  });
  const result = await callRest(rest, token, {
    method: "POST",
    url: `${SHEETS}/${encodeURIComponent(id)}:batchUpdate`,
    body: {
      requests: [
        {
          addSheet: {
            properties: {
              sheetId,
              title,
              hidden: true,
              gridProperties: { rowCount: Math.max(2, payloads.length + 1), columnCount: 3, frozenRowCount: 1 },
            },
          },
        },
        metadata(sheetId, log.role),
        metadata(ledger.id, ANCHOR),
        {
          updateCells: {
            start: { sheetId, rowIndex: 0, columnIndex: 0 },
            rows: [HEADER, ...payloads.map(row)].map((cells) => ({
              values: cells.map((text) => ({ userEnteredValue: { stringValue: text } })),
            })),
            fields: "userEnteredValue",
          },
        },
      ],
    },
  });
  return result.ok ? "confirmed" : wroteNothing(result.failure) ? "not-written" : "unknown";
}

/**
 * Appends payloads to the records tab in one request. `alive` is the last look before the write: when it says no,
 * nothing is sent. Callers confirm a `confirmed` or `unknown` write by reading it back, never by sending it again.
 */
export async function appendLog(
  rest: RestClient,
  token: string,
  id: string,
  log: AppendLog,
  payloads: readonly unknown[],
  alive: () => boolean = () => true,
): Promise<LogAppend> {
  const found = await inspect(rest, token, id, log);
  if (found.status !== "ok") return found;
  if (!alive()) return { status: "cancelled" };
  const tab = found.tabs.find((entry) => entry.markers.includes(log.role));
  // Without its ledger tab the sheet was closed by a restore, and what is added to it would be lost sight of.
  const open = found.tabs.some((entry) => entry.markers.includes(ANCHOR) && entry.title === LEDGER_TAB);
  if (tab === undefined || !open) return { status: "missing-tab" };
  const answer = await callRest(rest, token, {
    method: "POST",
    url: valuesUrl(id, quotedRange(tab.title, "A:C"), "append"),
    body: { values: payloads.map(row) },
  });
  return { status: answer.ok ? "confirmed" : wroteNothing(answer.failure) ? "not-written" : "unknown" };
}
