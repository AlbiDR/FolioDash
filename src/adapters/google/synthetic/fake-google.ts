import type { RestClient, RestRequest, RestResponse } from "../rest";
import type { SignInResult } from "../../../applications/session/session-model";

import {
  DRIVE_FOLDER,
  type FakeFile,
  type FakeTab,
  type Fault,
  newTab,
  parseUrl,
  tabNameOf,
  type GridSize,
  type ParsedUrl,
  copyTab,
  cellsOf,
  putCells,
  type FakeImport,
  shownCell,
} from "./fake-google-model";
import { applyBatchRequest } from "./fake-google-batch";

/** The id Google gives the top of a person's Drive in the synthetic account. */
export const MY_DRIVE = "my-drive";
const SPREADSHEET = "application/vnd.google-apps.spreadsheet";
const stamp = (file: FakeFile): string => new Date(1_700_000_000_000 + file.createdTime * 1000).toISOString();

/**
 * A small, faithful stand-in for the parts of Google Drive and Google Sheets the
 * app uses: creating and tagging a file, finding it by tag or name, and reading,
 * appending to, writing and clearing tabs. It can refuse, lose answers and let
 * "someone else" write in between. It is a test double, not proof that real
 * Google behaves this way.
 */
export class FakeGoogle {
  token = "good-token";
  /** Signs in at once with the current token, as a session's `signIn` dependency. */
  readonly signIn = (): Promise<SignInResult> =>
    Promise.resolve({ ok: true, accessToken: this.token, expiresInSeconds: 3600 });
  /** The signed-in account's address, as Drive's about.get reports it. A reserved test domain, not a real person. */
  account = "person@example.test";
  /** Google does not always honour "hidden" when a tab is created; this reproduces that. */
  ignoreHiddenOnCreate = false;
  nextTabId = 100;
  readonly spreadsheetMetadata = new Map<string, Record<string, unknown>[]>();
  readonly namedRanges = new Map<string, Set<string>>();
  /** Every structural request seen, so a test can check what was asked of Google. */
  requests: Record<string, unknown>[] = [];
  batches: Record<string, unknown>[][] = [];
  files = new Map<string, FakeFile>();
  workbooks = new Map<string, Map<string, FakeTab>>();
  faults: Fault[] = [];
  calls: string[] = [];
  /** Runs once after the nth values read, so a test can write "from another tab" at that moment. */
  afterRead: { readonly count: number; readonly run: () => void } | null = null;
  /** The time Google stamps on a file it makes. Without it every file is one second younger than the last. */
  now: (() => number) | null = null;
  /** Answers a formula that asks the web for a table. The spreadsheet must allow it first, as on real Google. */
  imports: ((formula: string, keyCell: unknown) => FakeImport) | null = null;
  readonly importsAllowed = new Set<string>();
  private readCount = 0;
  private nextId = 1;
  private clock = 1;

  readonly client: RestClient = (request) => this.handle(request);

  callsMatching(pattern: RegExp): string[] {
    return this.calls.filter((call) => pattern.test(call));
  }

  /** The person deleted the spreadsheet for good: it can no longer be opened or found. */
  deleteWorkbook(workbookId: string): void {
    this.workbooks.delete(workbookId);
    this.files.delete(workbookId);
  }

  /** Every Drive folder that is not in the trash. */
  folders(): FakeFile[] {
    return [...this.files.values()].filter((file) => file.mimeType === DRIVE_FOLDER && !file.trashed);
  }

  tab(workbookId: string, name: string): FakeTab | undefined {
    return this.workbooks.get(workbookId)?.get(name);
  }

  private respond(status: number, body: unknown): RestResponse {
    return { status, json: () => Promise.resolve(body) };
  }

  private handle(request: RestRequest): Promise<RestResponse> {
    const url = parseUrl(request.url);
    this.calls.push(`${request.method} ${url.pathname}`);
    if (request.headers["Authorization"] !== `Bearer ${this.token}`)
      return Promise.resolve(this.respond(401, { error: "unauthenticated" }));

    const label = `${request.method} ${decodeURIComponent(url.pathname)}`;
    const faultIndex = this.faults.findIndex(
      (fault) =>
        fault.match.test(label) &&
        (fault.append === undefined || fault.append === (request.body?.includes('"appendCells"') === true)),
    );
    const fault = faultIndex >= 0 ? this.faults.splice(faultIndex, 1)[0] : undefined;
    try {
      if (fault !== undefined && fault.applyFirst !== true) return Promise.resolve(this.fail(fault));
      const answer = this.route(request, url);
      if (fault !== undefined) return Promise.resolve(this.fail(fault));
      return Promise.resolve(answer);
    } catch (error) {
      // A lost connection rejects, as fetch does.
      return Promise.reject(error instanceof Error ? error : new Error("connection lost"));
    }
  }

  private fail(fault: Fault): RestResponse {
    if (fault.network === true) throw new Error("connection lost");
    return this.respond(fault.status ?? 500, { error: "fault" });
  }

  private route(request: RestRequest, url: ParsedUrl): RestResponse {
    const path = decodeURIComponent(url.pathname);
    const body = request.body === undefined ? null : (JSON.parse(request.body) as Record<string, unknown>);

    if (request.method === "GET" && path === "/drive/v3/about")
      return this.respond(200, { user: { emailAddress: this.account } });
    if (request.method === "GET" && path === "/drive/v3/files")
      return this.listFiles(url.query("q") ?? "", Number(url.query("pageSize") ?? "100"), url.query("orderBy") ?? "");
    if (request.method === "POST" && path === "/drive/v3/files") return this.createFile(body);
    const copied = /^\/drive\/v3\/files\/([^/]+)\/copy$/u.exec(path);
    if (request.method === "POST" && copied !== null) return this.copyFile(copied[1] ?? "", body);
    const patch = /^\/drive\/v3\/files\/([^/]+)$/u.exec(path);
    if (request.method === "GET" && patch !== null) {
      const file = this.files.get(patch[1] ?? "");
      return file === undefined
        ? this.respond(404, {})
        : this.respond(200, {
            id: file.id,
            parents: file.parents ?? [MY_DRIVE],
            appProperties: file.appProperties,
            trashed: file.trashed,
          });
    }
    if (request.method === "PATCH" && patch !== null) {
      const file = this.files.get(patch[1] ?? "");
      if (file === undefined) return this.respond(404, {});
      Object.assign(file.appProperties, (body?.["appProperties"] as Record<string, string> | undefined) ?? {});
      if (body?.["trashed"] === true) file.trashed = true;
      if (typeof body?.["name"] === "string") file.name = body["name"];
      const leaving = (url.query("removeParents") ?? "").split(",");
      const joining = url.query("addParents");
      if (joining !== null)
        file.parents = [...(file.parents ?? [MY_DRIVE]).filter((parent) => !leaving.includes(parent)), joining];
      return this.respond(200, { id: file.id });
    }
    if (request.method === "POST" && path === "/v4/spreadsheets") return this.createSpreadsheet(body);
    const info = /^\/v4\/spreadsheets\/([^/:]+)$/u.exec(path);
    if (request.method === "GET" && info !== null) {
      const tabs = this.workbooks.get(info[1] ?? "");
      if (tabs === undefined) return this.respond(404, {});
      const range = url.query("ranges");
      if (range !== null && url.query("fields")?.includes("effectiveValue") === true)
        return this.shownGrid(info[1] ?? "", tabs, range);
      return this.respond(200, {
        developerMetadata: this.spreadsheetMetadata.get(info[1] ?? "") ?? [],
        namedRanges: [...(this.namedRanges.get(info[1] ?? "") ?? [])].map((namedRangeId) => ({ namedRangeId })),
        sheets: [...tabs.entries()].map(([title, tab]) => ({
          properties: {
            sheetId: tab.id,
            title,
            hidden: tab.hidden,
            gridProperties: { rowCount: tab.rowCount, columnCount: tab.columnCount },
          },
          developerMetadata: tab.developerMetadata,
          ...(tab.charts === undefined
            ? {}
            : { charts: Array.from({ length: tab.charts }, (_, chartId) => ({ chartId })) }),
          ...(tab.note === undefined ? {} : { data: [{ rowData: [{ values: [{ note: tab.note }] }] }] }),
        })),
      });
    }
    const readBatch = /^\/v4\/spreadsheets\/([^/]+)\/values:batchGet$/u.exec(path);
    if (request.method === "GET" && readBatch !== null) {
      const tabs = this.workbooks.get(readBatch[1] ?? "");
      if (tabs === undefined) return this.respond(404, {});
      const ranges = url.queryAll("ranges");
      if (ranges.some((range) => !tabs.has(tabNameOf(range)))) return this.respond(400, {});
      return this.respond(200, {
        valueRanges: ranges.map((range) => {
          const { row, column, lastRow, lastColumn } = cellsOf(range);
          const rows = tabs.get(tabNameOf(range))?.rows.slice(row, lastRow + 1);
          return {
            range,
            values: rows?.map((cells) => cells.slice(column, lastColumn + 1)),
          };
        }),
      });
    }
    const bulk = /^\/v4\/spreadsheets\/([^/]+)\/values:(batchClear|batchUpdate)$/u.exec(path);
    if (request.method === "POST" && bulk !== null) return this.bulkValues(bulk[1] ?? "", bulk[2] ?? "", body);
    const batch = /^\/v4\/spreadsheets\/([^/]+):batchUpdate$/u.exec(path);
    if (request.method === "POST" && batch !== null) return this.batchUpdate(batch[1] ?? "", body);

    const values = /^\/v4\/spreadsheets\/([^/]+)\/values\/(.+?)(:append|:clear)?$/u.exec(path);
    if (values !== null) return this.values(request, body, values[1] ?? "", values[2] ?? "", values[3] ?? "");
    return this.respond(400, { error: "unknown route" });
  }

  /** The cells of a range with what they show. A formula at its first cell spreads its answer from there. */
  private shownGrid(id: string, tabs: ReadonlyMap<string, FakeTab>, range: string): RestResponse {
    const tab = tabs.get(tabNameOf(range));
    if (tab === undefined) return this.respond(400, { error: "Unable to parse range" });
    const { row, column } = cellsOf(range);
    const entered = tab.rows[row]?.[column];
    const formula = typeof entered === "string" && entered.startsWith("=") ? entered : null;
    if (formula === null) return this.respond(200, { sheets: [{ data: [{}] }] });
    const answer: FakeImport = this.importsAllowed.has(id)
      ? (this.imports?.(formula, tab.rows[0]?.[1]) ?? {
          error: "Could not fetch url",
        })
      : { error: "Please use a desktop web browser to allow access" };
    const cells = "error" in answer ? [[answer]] : answer;
    const rowData = cells.map((values, down) => ({
      values: values.map((value, across) => shownCell(down === 0 && across === 0 ? formula : undefined, value)),
    }));
    return this.respond(200, { sheets: [{ data: [{ rowData }] }] });
  }

  private bulkValues(id: string, action: string, body: Record<string, unknown> | null): RestResponse {
    const tabs = this.workbooks.get(id);
    if (tabs === undefined) return this.respond(404, {});
    const tabOf = (range: string): FakeTab | undefined => tabs.get(tabNameOf(range));
    if (action === "batchClear") {
      for (const range of (body?.["ranges"] as string[] | undefined) ?? []) {
        const tab = tabOf(range);
        if (tab === undefined) return this.respond(400, { error: "Unable to parse range" });
        tab.rows = [];
      }
      return this.respond(200, {});
    }
    for (const entry of (body?.["data"] as { range: string; values: unknown[][] }[] | undefined) ?? []) {
      const tab = tabOf(entry.range);
      if (tab === undefined) return this.respond(400, { error: "Unable to parse range" });
      entry.values.forEach((row, index) => {
        tab.rows[index] = [...row];
      });
    }
    return this.respond(200, {});
  }

  private batchUpdate(id: string, body: Record<string, unknown> | null): RestResponse {
    const tabs = this.workbooks.get(id);
    if (tabs === undefined) return this.respond(404, {});
    const markers = new Set(this.namedRanges.get(id) ?? []);
    const metadataBefore = [...(this.spreadsheetMetadata.get(id) ?? [])];
    const metadata = [...metadataBefore];
    const requests = (body?.["requests"] as Record<string, unknown>[] | undefined) ?? [];
    this.batches.push(requests);
    // Google applies a batch whole or not at all, so work on copies and keep them only if every step succeeds.
    const backup = new Map([...tabs.entries()].map(([title, tab]) => [title, copyTab(tab)] as const));
    const restore = (): void => {
      this.spreadsheetMetadata.set(id, metadataBefore);
      tabs.clear();
      for (const [title, tab] of backup) tabs.set(title, tab);
    };
    for (const request of requests) {
      this.requests.push(request);
      const spreadsheet = request["updateSpreadsheetProperties"] as { properties: Record<string, unknown> } | undefined;
      if (spreadsheet?.properties["importFunctionsExternalUrlAccessAllowed"] === true) this.importsAllowed.add(id);
      const named = request["addNamedRange"] as { namedRange: { namedRangeId: string } } | undefined;
      if (named !== undefined) {
        if (markers.has(named.namedRange.namedRangeId)) {
          restore();
          return this.respond(400, { error: "Named range ID already exists" });
        }
        markers.add(named.namedRange.namedRangeId);
      }
      const addMetadata = request["createDeveloperMetadata"] as
        { developerMetadata: Record<string, unknown> & { location?: { spreadsheet?: boolean } } } | undefined;
      const removeMetadata = request["deleteDeveloperMetadata"] as
        | { dataFilter: { developerMetadataLookup: { metadataKey: string; metadataLocation?: { sheetId: number } } } }
        | undefined;
      const place = removeMetadata?.dataFilter.developerMetadataLookup.metadataLocation;
      if (removeMetadata !== undefined && place !== undefined) {
        const { metadataKey } = removeMetadata.dataFilter.developerMetadataLookup;
        const tab = [...tabs.values()].find((candidate) => candidate.id === place.sheetId);
        if (tab !== undefined)
          tab.developerMetadata = tab.developerMetadata.filter((entry) => entry["metadataKey"] !== metadataKey);
      } else if (removeMetadata !== undefined) {
        for (let index = metadata.length - 1; index >= 0; index--)
          if (metadata[index]?.["metadataKey"] === removeMetadata.dataFilter.developerMetadataLookup.metadataKey)
            metadata.splice(index, 1);
      }
      if (addMetadata?.developerMetadata.location?.spreadsheet === true) {
        metadata.push(addMetadata.developerMetadata);
        continue;
      }
      const problem = applyBatchRequest(tabs, request, this);
      if (problem !== null) {
        restore();
        return this.respond(400, { error: problem });
      }
    }
    this.spreadsheetMetadata.set(id, metadata);
    this.namedRanges.set(id, markers);
    return this.respond(200, {});
  }

  private stampNow(): number {
    return this.now === null ? this.clock++ : (this.now() - 1_700_000_000_000) / 1000 + this.clock++ / 1e6;
  }

  /** A copy has every tab, hidden ones and their markers included, and loses the hidden properties of the file itself. */
  private copyFile(id: string, body: Record<string, unknown> | null): RestResponse {
    const source = this.workbooks.get(id);
    if (source === undefined || this.files.get(id) === undefined) return this.respond(404, {});
    const answer = this.createFile({ ...body, mimeType: SPREADSHEET });
    const own = [...this.files.keys()].at(-1) ?? "";
    this.workbooks.set(own, new Map([...source].map(([title, tab]) => [title, copyTab(tab)] as const)));
    this.spreadsheetMetadata.set(own, [...(this.spreadsheetMetadata.get(id) ?? [])]);
    this.namedRanges.set(own, new Set(this.namedRanges.get(id) ?? []));
    return answer;
  }

  /** Drive's own create call: folders, and spreadsheets that must be named, tagged and placed in one request. */
  private createFile(body: Record<string, unknown> | null): RestResponse {
    const spreadsheet = body?.["mimeType"] === SPREADSHEET;
    const parents = body?.["parents"] as string[] | undefined;
    const file: FakeFile = {
      id: `${spreadsheet ? "sheet" : "folder"}-${String(this.nextId++)}`,
      name: (body?.["name"] as string | undefined) ?? "Untitled",
      mimeType: (body?.["mimeType"] as string | undefined) ?? "",
      appProperties: { ...(body?.["appProperties"] as Record<string, string> | undefined) },
      trashed: false,
      createdTime: this.stampNow(),
      ...(parents === undefined ? {} : { parents }),
    };
    this.files.set(file.id, file);
    // Google puts one empty tab, named in the account's language, in a spreadsheet made this way.
    if (spreadsheet) this.workbooks.set(file.id, new Map([["Foglio1", newTab(0, false, undefined)]]));
    return this.respond(200, { id: file.id, createdTime: stamp(file), appProperties: { ...file.appProperties } });
  }

  private listFiles(query: string, pageSize: number, orderBy: string): RestResponse {
    const tag = /appProperties has \{ key='([^']+)' and value='([^']+)' \}/u.exec(query);
    const name = /name='([^']+)'/u.exec(query);
    const type = /mimeType='([^']+)'/u.exec(query);
    const matches = [...this.files.values()]
      .filter((file) => !file.trashed)
      .filter((file) => (tag === null ? true : file.appProperties[tag[1] ?? ""] === tag[2]))
      .filter((file) => (name === null ? true : file.name === name[1]))
      .filter((file) => (type === null ? true : (file.mimeType ?? SPREADSHEET) === type[1]))
      .sort((left, right) => (left.createdTime - right.createdTime) * (orderBy.endsWith("desc") ? -1 : 1));
    return this.respond(200, {
      files: matches.slice(0, pageSize).map((file) => ({
        id: file.id,
        createdTime: stamp(file),
        appProperties: { ...file.appProperties },
      })),
    });
  }

  private createSpreadsheet(body: Record<string, unknown> | null): RestResponse {
    const id = `workbook-${String(this.nextId++)}`;
    const title =
      ((body?.["properties"] as Record<string, unknown> | undefined)?.["title"] as string | undefined) ?? "Untitled";
    const tabs = new Map<string, FakeTab>();
    type CreateSheet = {
      properties: { title: string; sheetId?: number; hidden?: boolean; gridProperties?: GridSize };
      developerMetadata?: Record<string, unknown>[];
      data?: {
        startRow?: number;
        startColumn?: number;
        rowData?: { values: { userEnteredValue?: { stringValue?: string; numberValue?: number } }[] }[];
      }[];
    };
    for (const sheet of (body?.["sheets"] as CreateSheet[] | undefined) ?? []) {
      const sheetId = sheet.properties.sheetId ?? this.nextTabId++;
      this.nextTabId = Math.max(this.nextTabId, sheetId + 1);
      const tab = newTab(
        sheetId,
        this.ignoreHiddenOnCreate ? false : sheet.properties.hidden === true,
        sheet.properties.gridProperties,
      );
      tab.developerMetadata = [...(sheet.developerMetadata ?? [])];
      for (const data of sheet.data ?? []) {
        (data.rowData ?? []).forEach((row, index) => {
          const values: unknown[] = Array.from({ length: data.startColumn ?? 0 }, () => "");
          values.push(
            ...row.values.map((cell) => cell.userEnteredValue?.stringValue ?? cell.userEnteredValue?.numberValue ?? ""),
          );
          tab.rows[(data.startRow ?? 0) + index] = values;
        });
      }
      tabs.set(sheet.properties.title, tab);
    }
    this.workbooks.set(id, tabs);
    this.files.set(id, { id, name: title, appProperties: {}, trashed: false, createdTime: this.stampNow() });
    return this.respond(200, { spreadsheetId: id });
  }

  private values(
    request: RestRequest,
    body: Record<string, unknown> | null,
    id: string,
    range: string,
    action: string,
  ): RestResponse {
    const tabs = this.workbooks.get(id);
    if (tabs === undefined) return this.respond(404, {});
    const tab = tabs.get(tabNameOf(range));
    if (tab === undefined) return this.respond(400, { error: "Unable to parse range" });

    if (request.method === "GET") {
      this.readCount++;
      const snapshot = tab.rows.map((row) => [...row]);
      const answer = this.respond(200, snapshot.length === 0 ? { range } : { range, values: snapshot });
      if (this.afterRead !== null && this.readCount === this.afterRead.count) {
        const { run } = this.afterRead;
        this.afterRead = null;
        run();
      }
      return answer;
    }
    const incoming = ((body?.["values"] as unknown[][] | undefined) ?? []).map((row) => [...row]);
    const { row: top, column: left, lastRow, lastColumn } = cellsOf(range);
    const whole = top === 0 && left === 0;
    if (action === ":clear") {
      if (whole) tab.rows = [];
      else
        for (const cells of tab.rows.slice(top, lastRow + 1))
          for (let at = left; at < cells.length && at <= lastColumn; at++) cells[at] = "";
      return this.respond(200, {});
    }
    if (action === ":append") {
      tab.rows.push(...incoming);
      return this.respond(200, { updates: { updatedRows: incoming.length } });
    }
    // Writes at the top left of the range, replacing what is there.
    incoming.forEach((row, index) => {
      if (whole) tab.rows[index] = row;
      else putCells(tab, top + index, left, row);
    });
    return this.respond(200, { updatedRows: incoming.length });
  }
}
