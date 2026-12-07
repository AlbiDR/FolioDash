import { describe, expect, it } from "vitest";
import { twoSavedMonths } from "../../../../tests/fixtures/saved-months";
import {
  date,
  first,
  readyWorkbook,
  second,
  setup,
} from "../../../../tests/fixtures/google-adapters/direct-ledger-support";
import { commitDirect, outcomeDirect, readDirect, restoreDirect } from "../direct-ledger";
import type { RestClient } from "../rest";
import { LEDGER_TAB } from "../sheets-layout";

describe("device restore publication", () => {
  it("ignores historical range claims when an emptied workbook is restored again", async () => {
    const copy = twoSavedMonths().ledger;
    const { google, deps } = setup();
    const workbook = await readyWorkbook(google);
    expect(await commitDirect(deps, google.token, workbook.id, first())).toMatchObject({ status: "committed" });
    const tab = google.tab(workbook.id, LEDGER_TAB);
    if (tab === undefined) throw new Error("Ledger tab missing.");
    const historicalClaims = new Set(["FolioDash_commit_historical"]);
    google.namedRanges.set(workbook.id, historicalClaims);
    for (let attempt = 0; attempt < 2; attempt++) {
      tab.rows = tab.rows.slice(0, 1);
      expect(await restoreDirect(deps, google.token, copy, workbook)).toMatchObject({ status: "restored" });
      expect(google.namedRanges.get(workbook.id)).toEqual(new Set(["FolioDash_commit_historical"]));
      expect(tab.rows.filter((row) => row[1] === "COMMIT")).toHaveLength(1);
    }
  });

  it("stops a restore when its final read sees a fresh import into the empty ledger", async () => {
    const copy = twoSavedMonths().ledger;
    const { google, deps } = setup();
    const workbook = await readyWorkbook(google);
    let reads = 0;
    const rest: RestClient = async (request) => {
      if (request.url.includes("/values/") && ++reads === 2)
        expect(await commitDirect(deps, google.token, workbook.id, first())).toMatchObject({ status: "committed" });
      return google.client(request);
    };
    expect(await restoreDirect({ ...deps, rest }, google.token, copy, workbook)).toEqual({ status: "stale", workbook });
    expect(google.tab(workbook.id, LEDGER_TAB)?.rows.filter((row) => row[1] === "COMMIT")).toHaveLength(1);
    expect(google.namedRanges.get(workbook.id)?.size ?? 0).toBe(0);
  });

  it.each(["restore", "import"] as const)(
    "lets only the %s win when restore and first import append to the same empty ledger",
    async (winner) => {
      const copy = twoSavedMonths().ledger;
      const { google, deps } = setup();
      const workbook = await readyWorkbook(google);
      let releaseWinner!: () => void;
      const winnerCommitted = new Promise<void>((resolve) => {
        releaseWinner = resolve;
      });
      const writer =
        (kind: "restore" | "import"): RestClient =>
        async (request) => {
          if (request.body?.includes('"appendCells"') !== true) return google.client(request);
          if (kind !== winner) await winnerCommitted;
          try {
            return await google.client(request);
          } finally {
            if (kind === winner) releaseWinner();
          }
        };
      const [restored, imported] = await Promise.all([
        restoreDirect({ ...deps, rest: writer("restore") }, google.token, copy, workbook),
        commitDirect({ ...deps, rest: writer("import") }, google.token, workbook.id, first()),
      ]);
      expect(restored.status).toBe(winner === "restore" ? "restored" : "not-empty");
      expect(imported.status).toBe(winner === "import" ? "committed" : "stale");
      expect(google.tab(workbook.id, LEDGER_TAB)?.rows.filter((row) => row[1] === "COMMIT")).toHaveLength(2);
      expect(google.namedRanges.get(workbook.id)?.size ?? 0).toBe(0);
      expect(await outcomeDirect(google.client, google.token, workbook.id, first().commandId)).toEqual({
        status: winner === "import" ? "committed" : "not-found",
      });
      const check = await readDirect(google.client, google.token, workbook.id);
      expect(check.status === "ok" && check.state.snapshots).toHaveLength(winner === "restore" ? 2 : 1);
    },
  );

  it("reconciles a lost restore acknowledgement by checking its receipt and revision", async () => {
    const copy = twoSavedMonths().ledger;
    const { google, deps } = setup();
    const workbook = await readyWorkbook(google);
    google.faults.push({ match: /:batchUpdate$/u, append: true, network: true, applyFirst: true });
    expect(await restoreDirect(deps, google.token, copy, workbook)).toMatchObject({
      status: "restored",
      ledger: { snapshots: copy.snapshots },
    });
    expect(google.callsMatching(/POST .*:batchUpdate$/u)).toHaveLength(1);
  });

  it("keeps a monthly restore in the destination it created when a retry follows a lost response", async () => {
    const copy = twoSavedMonths().ledger;
    const { google, deps } = setup();
    google.faults.push({ match: /:batchUpdate$/u, append: true, network: true });
    const uncertain = await restoreDirect(deps, google.token, copy, null);
    if (uncertain.status !== "unknown") throw new Error("The injected interruption was not detected.");
    google.faults.push({ match: /:batchUpdate$/u, append: true, network: true, applyFirst: true });
    const saved = await restoreDirect(deps, google.token, copy, null);
    expect(saved).toMatchObject({ status: "restored", workbook: uncertain.workbook });
    expect(google.files.size).toBe(1);
    expect(await restoreDirect(deps, google.token, copy, null)).toMatchObject({
      status: "restored",
      workbook: uncertain.workbook,
    });
    expect(google.tab(uncertain.workbook.id, LEDGER_TAB)?.rows.filter((row) => row[1] === "COMMIT")).toHaveLength(1);
  });

  it.each([true, false])(
    "reports unknown when restore may have written (applied: %s) and read-back is unavailable",
    async (applied) => {
      const copy = twoSavedMonths().ledger;
      const { google, deps } = setup();
      const workbook = await readyWorkbook(google);
      let appends = 0;
      const rest: RestClient = async (request) => {
        if (request.body?.includes('"appendCells"') === true) {
          appends++;
          if (applied) await google.client(request);
          throw new Error("Lost acknowledgement");
        }
        if (appends > 0 && request.url.includes("/values/")) throw new Error("Read-back unavailable");
        return google.client(request);
      };
      expect(await restoreDirect({ ...deps, rest }, google.token, copy, workbook)).toEqual({
        status: "unknown",
        workbook,
      });
      expect(appends).toBe(1);
      expect(google.tab(workbook.id, LEDGER_TAB)?.rows.filter((row) => row[1] === "COMMIT")).toHaveLength(
        applied ? 1 : 0,
      );
    },
  );

  it("confirms its own revision and returns the current ledger after a later import", async () => {
    const fixture = twoSavedMonths();
    const copy = fixture.ledger;
    const { google, deps } = setup();
    const workbook = await readyWorkbook(google);
    const rest: RestClient = async (request) => {
      const response = await google.client(request);
      if (request.body?.includes('"appendCells"') === true) {
        const published = await readDirect(google.client, google.token, workbook.id);
        if (published.status !== "ok") throw new Error("Expected a checked restore revision.");
        const later = { ...second(published.state.revision), date: date("2026-03-31") };
        // Use the source fixture's own fund identities and transition commands.
        const previous = copy.snapshots.at(-1);
        if (previous === undefined) throw new Error("Expected a previous snapshot.");
        later.commands = fixture.keeps;
        later.statement = {
          funds: copy.funds.map((fund) => {
            const holding = previous.holdings[fund.isin];
            if (holding === undefined) throw new Error("Expected a holding in the restore fixture.");
            return { isin: fund.isin, name: fund.fullName, marketValue: holding.value };
          }),
          fundsSubtotal: previous.fundsSubtotal,
        };
        expect(await commitDirect(deps, google.token, workbook.id, later)).toMatchObject({ status: "committed" });
      }
      return response;
    };
    const result = await restoreDirect({ ...deps, rest }, google.token, copy, workbook);
    expect(result.status).toBe("restored");
    if (result.status === "restored")
      expect(result.ledger.snapshots.map((snapshot) => snapshot.date)).toEqual([
        ...copy.snapshots.map((snapshot) => snapshot.date),
        "2026-03-31",
      ]);
  });
});
