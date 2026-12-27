import { type RestClient, type RestResult, callRest } from "../rest";
import {
  CHECKPOINT_METADATA_KEY,
  CHECKPOINT_RECORD_ROLE,
  EXPENSE_METADATA_KEY,
  EXPENSE_RECORD_ROLE,
  PAGE_MARK_METADATA_KEY,
  VIEW_METADATA_KEY,
} from "../sheets-layout";
import { SHEETS } from "./sheets-api";
import { asRecord } from "../../../core/values/record";

export interface TabInfo {
  readonly id: number;
  readonly title: string;
  readonly hidden: boolean;
  readonly columns: number;
  readonly viewRoles: readonly string[];
  readonly financialRecords: boolean;
  readonly expenseRecords: boolean;
  readonly checkpointRecords: boolean;
  /** The save an archive page was made from. Only pages of the statement archive carry it. */
  readonly mark?: string;
}

export function viewMetadata(sheetId: number, role: string): Record<string, unknown> {
  return { metadataKey: VIEW_METADATA_KEY, metadataValue: role, location: { sheetId }, visibility: "DOCUMENT" };
}

/** Marks a page of the archive with the save it was made from, in place of the mark it had. */
export function pageMarkRequests(sheetId: number, mark: string, marked: boolean): unknown[] {
  const lookup = { metadataKey: PAGE_MARK_METADATA_KEY, metadataLocation: { sheetId } };
  return [
    ...(marked ? [{ deleteDeveloperMetadata: { dataFilter: { developerMetadataLookup: lookup } } }] : []),
    {
      createDeveloperMetadata: {
        developerMetadata: {
          metadataKey: PAGE_MARK_METADATA_KEY,
          metadataValue: mark,
          location: { sheetId },
          visibility: "DOCUMENT",
        },
      },
    },
  ];
}

/** Whether a marker location names this whole tab. Google omits sheet zero's ID and says only `locationType: "SHEET"`. */
export function sheetLocation(value: unknown, sheetId: number): boolean {
  const location = asRecord(value);
  return (
    location !== null &&
    location["dimensionRange"] === undefined &&
    location["spreadsheet"] !== true &&
    (location["sheetId"] === sheetId ||
      (sheetId === 0 && location["sheetId"] === undefined && location["locationType"] === "SHEET"))
  );
}

export async function listTabs(
  rest: RestClient,
  accessToken: string,
  workbookId: string,
): Promise<RestResult<readonly TabInfo[]>> {
  const answer = await callRest(rest, accessToken, {
    method: "GET",
    url: `${SHEETS}/${encodeURIComponent(workbookId)}?fields=${encodeURIComponent("sheets(properties(sheetId,title,hidden,gridProperties(columnCount)),developerMetadata)")}`,
  });
  if (!answer.ok) return answer;
  const sheets = asRecord(answer.value)?.["sheets"];
  const tabs = (Array.isArray(sheets) ? (sheets as unknown[]) : []).flatMap((entry): TabInfo[] => {
    const properties = asRecord(asRecord(entry)?.["properties"]);
    // Google can omit a scalar's default value (sheet ID zero) in responses.
    const sheetId = properties?.["sheetId"] ?? 0;
    const columns = asRecord(properties?.["gridProperties"])?.["columnCount"];
    const metadata = asRecord(entry)?.["developerMetadata"];
    const financialRecords = (Array.isArray(metadata) ? metadata : []).some((item: unknown) => {
      const value = asRecord(item);
      const location = asRecord(value?.["location"]);
      return (
        value?.["metadataKey"] === EXPENSE_METADATA_KEY &&
        sheetLocation(location, typeof sheetId === "number" ? sheetId : -1)
      );
    });
    const expenseRecords = (Array.isArray(metadata) ? metadata : []).some((item: unknown) => {
      const value = asRecord(item);
      return (
        value?.["metadataKey"] === EXPENSE_METADATA_KEY &&
        value["metadataValue"] === EXPENSE_RECORD_ROLE &&
        sheetLocation(value["location"], typeof sheetId === "number" ? sheetId : -1)
      );
    });
    const checkpointRecords = (Array.isArray(metadata) ? metadata : []).some((item: unknown) => {
      const value = asRecord(item);
      return (
        value?.["metadataKey"] === CHECKPOINT_METADATA_KEY &&
        value["metadataValue"] === CHECKPOINT_RECORD_ROLE &&
        sheetLocation(value["location"], typeof sheetId === "number" ? sheetId : -1)
      );
    });
    const viewRoles = (Array.isArray(metadata) ? metadata : []).flatMap((item: unknown): string[] => {
      const value = asRecord(item);
      const location = asRecord(value?.["location"]);
      return value?.["metadataKey"] === VIEW_METADATA_KEY &&
        typeof value["metadataValue"] === "string" &&
        sheetLocation(location, typeof sheetId === "number" ? sheetId : -1) &&
        location?.["dimensionRange"] === undefined
        ? [value["metadataValue"]]
        : [];
    });
    const mark = (Array.isArray(metadata) ? (metadata as unknown[]) : [])
      .map(asRecord)
      .find(
        (value) =>
          value?.["metadataKey"] === PAGE_MARK_METADATA_KEY &&
          sheetLocation(value["location"], typeof sheetId === "number" ? sheetId : -1),
      )?.["metadataValue"];
    return typeof sheetId === "number" && typeof properties?.["title"] === "string"
      ? [
          {
            id: sheetId,
            title: properties["title"],
            hidden: properties["hidden"] === true,
            columns: typeof columns === "number" ? columns : 0,
            viewRoles,
            financialRecords,
            expenseRecords,
            checkpointRecords,
            ...(typeof mark === "string" ? { mark } : {}),
          },
        ]
      : [];
  });
  return { ok: true, value: tabs };
}

/** The role of the tab made for one bank statement. */
export const BANK_ROLE = /^Bank \d{4}-\d{2}-\d{2}$/u;
const BANK_TITLE = /^Bank \d{4}-\d{2}-\d{2}(?: \([1-9]\d*\))?$/u;

/** A tab made for one bank statement in the portfolio spreadsheet, as every version did before the statement archive. */
export function isBankTab(tab: TabInfo): boolean {
  return tab.viewRoles.some((role) => BANK_ROLE.test(role)) || BANK_TITLE.test(tab.title);
}

/** For a statement's tab: a spreadsheet that keeps such tabs gets the new one too, and one without them stays lean. */
export const besideBankTabs = (tabs: readonly TabInfo[]): boolean => tabs.some(isBankTab);
