import { describe, expect, it } from "vitest";
import type { RestRequest } from "../../../../../adapters/google/rest";
import type { Session } from "../session";
import {
  date,
  february,
  january,
  keep,
  saved,
  start,
  statement,
  world,
} from "../../../../../../tests/fixtures/session/session-test-support";

const isTabList = (request: RestRequest): boolean => decodeURIComponent(request.url).includes("fields=sheets(");
const isRows = (request: RestRequest): boolean => request.method === "GET" && request.url.includes("/values/");

type Trouble = "lost" | 401 | null;
type Interrupt = (session: Session) => Promise<Trouble>;

/**
 * A session with January saved, whose next save meets `interrupt` once its last look before the write is under way: both
 * requests of that look, or the tab list alone.
 */
async function readyToInsert(interrupt: Interrupt, meets: "both" | "tab list" = "both") {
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
      if (inserting && rows === 2 && ((meets === "both" && isRows(request)) || isTabList(request))) {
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
    google,
    make,
    commandId,
    workbookId,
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

/** An interruption that lasts until `answer` is called; `asked` settles once the save waits for it. */
function held() {
  let ask: () => void = () => undefined;
  let answer: (trouble: Trouble) => void = () => undefined;
  const asked = new Promise<void>((resolve) => (ask = resolve));
  const answered = new Promise<Trouble>((resolve) => (answer = resolve));
  const interrupt: Interrupt = () => {
    ask();
    return answered;
  };
  return { interrupt, asked, answer };
}

describe("a history change that ended before anything was sent", () => {
  it.each(["both", "tab list"] as const)(
    "is settled by one check when the app closed while the last look (%s) was unanswered",
    async (meets) => {
      const wait = held();
      const { sent, first, make, commandId, workbookId } = await readyToInsert(wait.interrupt, meets);
      void first();
      await wait.asked;
      const reopened = make();
      await reopened.connect();
      expect(reopened.state.pendingRevision).toBe(commandId);
      expect((await saved(reopened, february)).status).toBe("not-saved");
      expect(await reopened.save.check(commandId, workbookId)).toEqual({ status: "not-recorded" });
      expect(reopened.state.pendingRevision).toBeNull();
      expect(sent()).toBe(0);
      expect((await saved(reopened, february)).status).toBe("recorded");
      await reopened.idle();
    },
  );

  it("is settled by one check when the account was switched as the tab list was lost", async () => {
    const { sent, first, make, commandId, workbookId } = await readyToInsert(async (current) => {
      await current.reconnect({ differentAccount: true });
      return "lost";
    }, "tab list");
    expect((await first()).status).toBe("unknown");
    const reopened = make();
    await reopened.connect();
    expect(reopened.state.pendingRevision).toBe(commandId);
    expect(await reopened.save.check(commandId, workbookId)).toEqual({ status: "not-recorded" });
    expect(sent()).toBe(0);
    expect((await saved(reopened, february)).status).toBe("recorded");
    await reopened.idle();
  });

  it("sends nothing afterwards when another window had already called it not recorded", async () => {
    const wait = held();
    const { sent, first, make, commandId, workbookId } = await readyToInsert(wait.interrupt, "tab list");
    const waiting = first();
    await wait.asked;
    const other = make();
    await other.connect();
    expect(await other.save.check(commandId, workbookId)).toEqual({ status: "not-recorded" });
    wait.answer(null);
    expect((await waiting).status).toBe("unknown");
    expect(sent()).toBe(0);
    expect(await other.save.check(commandId, workbookId)).toEqual({ status: "not-recorded" });
  });

  it("is not called unrecorded when it was sent while another window was checking", async () => {
    const wait = held();
    const { google, sent, first, make, commandId, workbookId } = await readyToInsert(wait.interrupt, "tab list");
    const waiting = first();
    await wait.asked;
    let checking = false;
    const other = make({
      rest: async (request) => {
        const answer = await google.client(request);
        if (checking && isRows(request)) {
          checking = false;
          // The rows were read without the change. It is sent now, and its answer is lost.
          google.faults.push({ match: /:batchUpdate$/u, network: true, applyFirst: true });
          wait.answer(null);
          await waiting;
        }
        return answer;
      },
    });
    await other.connect();
    checking = true;
    expect((await other.save.check(commandId, workbookId)).status).toBe("cannot-tell");
    expect(sent()).toBe(1);
    expect(other.state.pendingRevision).toBe(commandId);
    expect((await other.save.check(commandId, workbookId)).status).toBe("recorded");
    expect(other.state.pendingRevision).toBeNull();
    await other.idle();
  });
});
