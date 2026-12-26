import { canonicalJson } from "../../../core/integrity/canonical-json";
import { sha256Hex } from "../../../core/integrity/sha256";
import { DENSE_ORDERED_SCHEMA } from "../../ledger/row-ledger-record";
import type { LedgerRow } from "../../ledger/row-ledger-store";
import { type RestClient, type RestResult, callRest } from "../rest";
import { LEDGER_COLUMNS, LEDGER_HEADER, LEDGER_TAB } from "../sheets-layout";
import { fail, SHEETS, valuesUrl } from "./sheets-api";
import { listTabs } from "./tabs";
import { asRecord } from "../../../core/values/record";

const TYPES = new Set<string>(["META", "SNAPSHOT", "TIMELINE", "SOURCE", "COMMIT"]);

export type LedgerTab = { readonly rows: readonly LedgerRow[] } | { readonly notALedger: true };

/** Reads every ledger row as text. A tab without the expected header is reported, never trusted. */
export async function readLedgerRows(
  rest: RestClient,
  accessToken: string,
  workbookId: string,
): Promise<RestResult<LedgerTab>> {
  const answer = await callRest(rest, accessToken, {
    method: "GET",
    url: valuesUrl(workbookId, `${LEDGER_TAB}!A1:D`, "read"),
  });
  if (!answer.ok) {
    // Google answers 400 when the tab does not exist, which is the same as "not a ledger". Any other unexpected
    // status (a timeout, a conflict) says nothing about the tab, so it stays a failure to read.
    return answer.failure === "unexpected" && answer.status === 400
      ? { ok: true, value: { notALedger: true } }
      : answer;
  }
  const values = asRecord(answer.value)?.["values"];
  const lines = Array.isArray(values) ? (values as unknown[]) : [];
  const header = Array.isArray(lines[0]) ? (lines[0] as unknown[]).map(String).join("|") : "";
  if (header !== LEDGER_HEADER.join("|")) return { ok: true, value: { notALedger: true } };
  const rows = lines.slice(1).map((line): LedgerRow => {
    const cells = (Array.isArray(line) ? (line as unknown[]) : []).map((cell) =>
      typeof cell === "string" ? cell : String(cell),
    );
    const [revision, type, payload, checksum] = cells;
    return {
      revision: revision ?? "",
      // An unknown type is kept as is so the store reports the ledger as damaged instead of hiding it.
      type: (TYPES.has(type ?? "") ? type : "UNKNOWN") as LedgerRow["type"],
      payload: payload ?? "",
      checksum: checksum ?? "",
    };
  });
  return { ok: true, value: { rows } };
}

function isOrderedDenseProposal(rows: readonly LedgerRow[]): boolean {
  const header = rows[0];
  return header?.type === "META" && asRecord(JSON.parse(header.payload))?.["schema"] === DENSE_ORDERED_SCHEMA;
}

/** The number of the ledger tab, which a write names it by. A spreadsheet without that tab is reported as not found. */
export async function findLedgerSheet(
  rest: RestClient,
  accessToken: string,
  workbookId: string,
): Promise<RestResult<number>> {
  const tabs = await listTabs(rest, accessToken, workbookId);
  if (!tabs.ok) return tabs;
  const ledger = tabs.value.find((tab) => tab.title === LEDGER_TAB);
  return ledger === undefined ? fail("not-found") : { ok: true, value: ledger.id };
}

/**
 * Appends one atomic batch to the tab with this number. Ordered proposals use append order as their predecessor check.
 * The number is never looked up again here: Google refuses a batch that names a tab which no longer exists, so a tab
 * that was deleted or replaced after `findLedgerSheet` takes no rows.
 */
export async function appendLedgerRows(
  rest: RestClient,
  accessToken: string,
  workbookId: string,
  sheetId: number,
  rows: readonly LedgerRow[],
  predecessor: readonly LedgerRow[],
  ordered = isOrderedDenseProposal(rows),
): Promise<RestResult<number>> {
  const marker = ordered ? null : `FolioDash_commit_${sha256Hex(canonicalJson(predecessor))}`;
  const answer = await callRest(rest, accessToken, {
    method: "POST",
    url: `${SHEETS}/${encodeURIComponent(workbookId)}:batchUpdate`,
    body: {
      requests: [
        ...(marker === null
          ? []
          : [
              {
                addNamedRange: {
                  namedRange: {
                    namedRangeId: marker,
                    name: marker,
                    range: {
                      sheetId,
                      startRowIndex: 0,
                      endRowIndex: 1,
                      startColumnIndex: 0,
                      endColumnIndex: 1,
                    },
                  },
                },
              },
            ]),
        {
          appendCells: {
            sheetId,
            rows: rows.map((row) => ({
              values: [row.revision, row.type, row.payload, row.checksum].map((value) => ({
                userEnteredValue: { stringValue: value },
              })),
            })),
            fields: "userEnteredValue",
          },
        },
      ],
    },
  });
  if (!answer.ok) return answer;
  // The caller reads back and checks complete committed content, not a response row count.
  return { ok: true, value: rows.length };
}

/**
 * Hides the ledger tab, which holds the checked records and should not be edited by
 * hand, and deletes any columns beyond the four it uses. Cosmetic and best effort:
 * Google does not always honour "hidden" when a tab is created, so it is done
 * afterwards too. Rows are never deleted here, because another device may be
 * appending to the ledger at that moment and a delete could take its rows.
 */
export async function tidyLedgerTab(rest: RestClient, accessToken: string, workbookId: string): Promise<boolean> {
  const tabs = await listTabs(rest, accessToken, workbookId);
  if (!tabs.ok) return false;
  const ledger = tabs.value.find((tab) => tab.title === LEDGER_TAB);
  if (ledger === undefined) return false;
  const requests: unknown[] = [];
  if (!ledger.hidden)
    requests.push({ updateSheetProperties: { properties: { sheetId: ledger.id, hidden: true }, fields: "hidden" } });
  if (ledger.columns > LEDGER_COLUMNS) {
    requests.push({
      deleteDimension: {
        range: { sheetId: ledger.id, dimension: "COLUMNS", startIndex: LEDGER_COLUMNS, endIndex: ledger.columns },
      },
    });
  }
  if (requests.length === 0) return true;
  const done = await callRest(rest, accessToken, {
    method: "POST",
    url: `${SHEETS}/${encodeURIComponent(workbookId)}:batchUpdate`,
    body: { requests },
  });
  return done.ok;
}
