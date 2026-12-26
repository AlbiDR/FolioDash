import { describe, expect, it } from "vitest";
import type { RestRequest } from "../../../../../adapters/google/rest";
import type { Session } from "../session";
import {
  date,
  january,
  keep,
  saved,
  start,
  statement,
  world,
} from "../../../../../../tests/fixtures/session/session-test-support";

const isTabList = (request: RestRequest): boolean => decodeURIComponent(request.url).includes("fields=sheets(");
const isRows = (request: RestRequest): boolean => request.method === "GET" && request.url.includes("/values/");

/** A session with January saved, whose next save meets `interrupt` once its last look before the write is under way. */
async function readyToInsert(interrupt: (session: Session) => Promise<"lost" | 401 | null>) {
  const { google, log, make } = world();
  let rows = 0;
  let inserting = false;
  let interrupted: ReturnType<typeof interrupt> | undefined;
  const session = make({
    signIn: (_client, _scope, options) => {
      log.signIns++;
      return options?.prompt === "select_account" ? Promise.resolve({ ok: false, reason: "closed" }) : google.signIn();
    },
    rest: async (request) => {
      if (inserting && isRows(request)) rows++;
      // The second look at the rows and the tab list are asked for together; both meet the same trouble.
      if (inserting && rows === 2 && (isRows(request) || isTabList(request))) {
        const trouble = await (interrupted ??= interrupt(session));
        if (trouble === 401) return { status: 401, json: () => Promise.resolve({}) };
        if (trouble === "lost" && isTabList(request)) throw new Error("connection lost");
      }
      return google.client(request);
    },
  });
  await session.connect();
  await saved(session, january);
  await session.idle();
  const workbookId = session.state.workbook?.id ?? "";
  const { revision } = session.state.ledger;
  const insert = session.save.backfill?.bind(session.save);
  if (insert === undefined) throw new Error("missing capability");
  const commandId = session.save.newCommandId();
  const send = () =>
    insert(
      [{ date: date("2025-12-31"), statement: statement(1000), commands: [start] }],
      [keep],
      commandId,
      revision,
      workbookId,
    );
  const appends = google.requests.filter((request) => request["appendCells"] !== undefined).length;
  const sent = () => google.requests.filter((request) => request["appendCells"] !== undefined).length - appends;
  return {
    session,
    log,
    sent,
    first: async () => {
      inserting = true;
      const result = await send();
      inserting = false;
      return result;
    },
    again: send,
  };
}

describe("a save interrupted while it takes its last look at the sheet", () => {
  it("says nothing was saved when the sign-in expired for both requests, and saves after signing in again", async () => {
    const { session, log, sent, first, again } = await readyToInsert(() => Promise.resolve(401));
    const connections: string[] = [];
    session.subscribe(() => connections.push(String(session.state.connection)));
    expect(await first()).toEqual({
      status: "not-saved",
      message: "Google rejected the sign-in, so nothing was saved. Try again.",
    });
    expect(sent()).toBe(0);
    // Two refusals of one access end it once.
    expect(connections.filter((connection, index) => connection !== connections[index - 1])).toHaveLength(2);
    expect(session.state.pendingRevision).toBeNull();
    const signIns = log.signIns;
    expect((await again()).status).toBe("recorded");
    expect(log.signIns).toBe(signIns + 1);
    expect(sent()).toBe(1);
  });

  it("leaves nothing to check when only the tab list was lost, so the same change can be sent again", async () => {
    const { session, sent, first, again } = await readyToInsert(() => Promise.resolve("lost"));
    expect(await first()).toEqual({
      status: "not-saved",
      message: "Google could not be reached, so nothing was saved. You can safely try again.",
    });
    expect(sent()).toBe(0);
    expect(session.state.pendingRevision).toBeNull();
    expect((await again()).status).toBe("recorded");
    expect(sent()).toBe(1);
  });

  it("does not call a save settled when the account was changed during both requests", async () => {
    const { session, first } = await readyToInsert(async (current) => {
      await current.reconnect({ differentAccount: true });
      return null;
    });
    expect((await first()).status).toBe("unknown");
    expect(session.state.workbook).toBeNull();
    expect(session.state.ledger.snapshots).toEqual([]);
  });
});
