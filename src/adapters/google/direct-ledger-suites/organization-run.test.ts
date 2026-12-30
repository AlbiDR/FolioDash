import { describe, expect, it } from "vitest";
import { rawGrid } from "../../../applications/ledger/sheet-grid";
import { ORGANIZATION_RUN_METADATA_KEY, VIEW_TAB } from "../sheets-layout";
import { ORGANIZATION_GROUP_TABS, writeGridTabs } from "../google-workbook";
import { setup, readyWorkbook } from "../../../../tests/fixtures/google-adapters/direct-ledger-support";

describe("organization outcome after a lost answer", () => {
  const grid = () => rawGrid({ date1904: false, rows: [[{ kind: "text", text: "Synthetic view" }]] });
  const tabs = () => [{ title: VIEW_TAB, grid: grid() }];
  const now = { delays: [0], wait: () => Promise.resolve() };
  const twice = { delays: [0, 0], wait: () => Promise.resolve() };
  const lost = { match: /:batchUpdate$/u, append: false, network: true } as const;
  const runMarker = (google: ReturnType<typeof setup>["google"], id: string) =>
    (google.spreadsheetMetadata.get(id) ?? []).find((item) => item["metadataKey"] === ORGANIZATION_RUN_METADATA_KEY);

  it("confirms an applied organization batch by reading back its run marker", async () => {
    const { google } = setup();
    const workbook = await readyWorkbook(google);
    google.faults.push({ ...lost, applyFirst: true });
    const options = { completeOrganization: true, runId: "run-applied", confirm: now };
    expect((await writeGridTabs(google.client, google.token, workbook.id, tabs(), options)).ok).toBe(true);
    expect(runMarker(google, workbook.id)?.["metadataValue"]).toBe("run-applied");
  });

  it("keeps an unapplied batch unconfirmed and never resends it", async () => {
    const { google } = setup();
    const workbook = await readyWorkbook(google);
    google.faults.push(lost);
    const sent = () => google.calls.filter((call) => call.endsWith(":batchUpdate")).length;
    const before = sent();
    const options = { completeOrganization: true, runId: "run-lost", confirm: twice };
    const written = await writeGridTabs(google.client, google.token, workbook.id, tabs(), options);
    expect(written).toMatchObject({ ok: false, failure: "network" });
    expect(sent()).toBe(before + 1);
    expect(runMarker(google, workbook.id)).toBeUndefined();
  });

  it("keeps checking after a rate-limited confirmation read", async () => {
    const { google } = setup();
    const workbook = await readyWorkbook(google);
    google.faults.push({ ...lost, applyFirst: true });
    let sent = false;
    let limited = false;
    const client: typeof google.client = (request) => {
      if (request.url.endsWith(":batchUpdate")) sent = true;
      else if (sent && !limited && request.url.includes("developerMetadata")) {
        limited = true;
        return Promise.resolve({ status: 429, json: () => Promise.resolve({ error: "quota" }) });
      }
      return google.client(request);
    };
    const options = { completeOrganization: true, runId: "run-limited", confirm: twice };
    expect((await writeGridTabs(client, google.token, workbook.id, tabs(), options)).ok).toBe(true);
    expect(limited).toBe(true);
  });

  it("does not claim an organization from an earlier run's marker", async () => {
    const { google } = setup();
    const workbook = await readyWorkbook(google);
    const run = (runId: string) =>
      writeGridTabs(google.client, google.token, workbook.id, tabs(), {
        completeOrganization: true,
        runId,
        confirm: now,
      });
    expect((await run("run-1")).ok).toBe(true);
    google.faults.push(lost);
    expect((await run("run-2")).ok).toBe(false);
    expect(runMarker(google, workbook.id)?.["metadataValue"]).toBe("run-1");
  });

  describe("a long history", () => {
    const many = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ title: `Synthetic view ${String(index + 1)}`, grid: grid() }));
    const batches = (google: ReturnType<typeof setup>["google"]) =>
      google.calls.filter((call) => call.endsWith(":batchUpdate")).length;

    it("is written in groups, and only the last group carries the run marker", async () => {
      const { google } = setup();
      const workbook = await readyWorkbook(google);
      const before = batches(google);
      const count = ORGANIZATION_GROUP_TABS * 2 + 5;
      const options = { completeOrganization: true, runId: "run-groups", confirm: now };
      expect((await writeGridTabs(google.client, google.token, workbook.id, many(count), options)).ok).toBe(true);
      expect(batches(google)).toBe(before + 3);
      expect(runMarker(google, workbook.id)?.["metadataValue"]).toBe("run-groups");
    });

    it("keeps one batch for a history that fits in a group", async () => {
      const { google } = setup();
      const workbook = await readyWorkbook(google);
      const before = batches(google);
      const options = { completeOrganization: true, runId: "run-one", confirm: now };
      await writeGridTabs(google.client, google.token, workbook.id, many(ORGANIZATION_GROUP_TABS), options);
      expect(batches(google)).toBe(before + 1);
    });

    it("stops at a failed group, never resends it and leaves the organization incomplete", async () => {
      const { google } = setup();
      const workbook = await readyWorkbook(google);
      const before = batches(google);
      let sent = 0;
      const client: typeof google.client = (request) => {
        if (request.url.endsWith(":batchUpdate") && ++sent === 2)
          return Promise.resolve({ status: 429, json: () => Promise.resolve({ error: "quota" }) });
        return google.client(request);
      };
      const options = { completeOrganization: true, runId: "run-stopped", confirm: now };
      const written = await writeGridTabs(
        client,
        google.token,
        workbook.id,
        many(ORGANIZATION_GROUP_TABS * 3),
        options,
      );
      expect(written.ok).toBe(false);
      expect(sent).toBe(2);
      expect(batches(google)).toBe(before + 1);
      expect(runMarker(google, workbook.id)).toBeUndefined();
      expect(written).toMatchObject({
        message: "Only part of your sheet was organized: 1 of 3 groups of tabs. The rest is still to do.",
      });
    });
  });
});
