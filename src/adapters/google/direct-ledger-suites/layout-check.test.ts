import { describe, expect, it } from "vitest";
import { needsOrganization } from "../google-workbook";
import type { RestClient, RestRequest, RestResponse } from "../rest";
import { ORGANIZATION_METADATA_KEY, ORGANIZATION_VERSION } from "../sheets-layout";

const VIEW = "Bank 2026-01-31";
const answer = (status: number, value: unknown = {}): RestResponse => ({ status, json: () => Promise.resolve(value) });
const layout = (version: string) =>
  answer(200, {
    developerMetadata: [
      { metadataKey: ORGANIZATION_METADATA_KEY, metadataValue: version, location: { spreadsheet: true } },
    ],
  });
const tabs = (...titles: string[]) =>
  answer(200, { sheets: titles.map((title, sheetId) => ({ properties: { sheetId, title } })) });
const isTabRead = (request: RestRequest): boolean => decodeURIComponent(request.url).includes("fields=sheets(");

/** Answers the version read and the tab read separately; null is a request whose answer never comes back. */
function client(version: RestResponse | null, listing: RestResponse | null) {
  const requests: RestRequest[] = [];
  const rest: RestClient = (request) => {
    requests.push(request);
    const response = isTabRead(request) ? listing : version;
    return response === null ? Promise.reject(new Error("lost")) : Promise.resolve(response);
  };
  return { rest, requests };
}

describe("the connection-time layout check", () => {
  it("asks for the version and the tabs side by side, and only reads", async () => {
    const waiting: (() => void)[] = [];
    const requests: RestRequest[] = [];
    const rest: RestClient = (request) => {
      requests.push(request);
      return new Promise((done) => {
        waiting.push(() => {
          done(isTabRead(request) ? tabs(VIEW) : layout(ORGANIZATION_VERSION));
        });
      });
    };
    const result = needsOrganization(rest, "token", "book", [VIEW]);
    await Promise.resolve();
    // Neither has been answered yet, so the second did not wait for the first.
    expect(requests.map((request) => [request.method, isTabRead(request)])).toEqual([
      ["GET", false],
      ["GET", true],
    ]);
    for (const reply of waiting.toReversed()) reply();
    expect(await result).toEqual({ ok: true, value: false, bankTabs: 1, incomplete: false });
    expect(requests).toHaveLength(2);
  });

  it("asks only for the version when no view is expected", async () => {
    const { rest, requests } = client(layout("1"), null);
    expect(await needsOrganization(rest, "token", "book")).toEqual({ ok: true, value: true });
    expect(requests).toHaveLength(1);
  });

  it.each([
    ["a refused", () => Promise.resolve(answer(503)), "unavailable"],
    ["a lost", () => Promise.reject(new Error("lost")), "network"],
  ])("reports %s version read at once while the tab read is still unanswered", async (_, reply, failure) => {
    const rest: RestClient = (request) => (isTabRead(request) ? new Promise<RestResponse>(() => undefined) : reply());
    let reported: unknown = "still waiting";
    void needsOrganization(rest, "token", "book", [VIEW]).then((result) => {
      reported = result;
    });
    // Far more turns than the version's answer needs; the tabs' answer never comes.
    for (let turn = 0; turn < 50; turn += 1) await Promise.resolve();
    expect(reported).toEqual({ ok: false, failure });
  });

  const current = layout(ORGANIZATION_VERSION);
  it.each([
    [
      "a bank tab missing beside others",
      current,
      tabs("Bank 2025-12-31"),
      { ok: true, value: false, bankTabs: 1, incomplete: true },
    ],
    [
      "nothing missing in a spreadsheet without bank tabs",
      current,
      tabs("Other", "Bank account"),
      { ok: true, value: false, bankTabs: 0, incomplete: false },
    ],
    [
      "an old version with every view there",
      layout("1"),
      tabs(VIEW),
      { ok: true, value: true, bankTabs: 1, incomplete: false },
    ],
    ["an old version although the tabs were refused", layout("1"), answer(403), { ok: true, value: true }],
    ["an old version although the tabs were lost", layout("1"), null, { ok: true, value: true }],
    ["the tabs' failure when the version is current", current, answer(503), { ok: false, failure: "unavailable" }],
    ["the tabs' lost answer when the version is current", current, null, { ok: false, failure: "network" }],
    [
      "the version's failure although the tabs were read",
      answer(401),
      tabs(VIEW),
      { ok: false, failure: "unauthorised" },
    ],
    ["the version's failure when both failed", answer(404), null, { ok: false, failure: "not-found" }],
    ["the version's lost answer when both failed", null, answer(403), { ok: false, failure: "network" }],
  ])("reports %s", async (_, version, listing, expected) => {
    expect(await needsOrganization(client(version, listing).rest, "token", "book", [VIEW])).toEqual(expected);
  });
});
