import { describe, expect, it } from "vitest";
import type { SessionDeps } from "../stack/session-policy";
import type { RecordRequest } from "../../../../../applications/import/import-model";
import { insertedByOlderApp } from "../../../../../../tests/fixtures/google-adapters/older-insertion";
import {
  date,
  statement,
  start,
  keep,
  january,
  february,
  march,
  world,
  saved,
} from "../../../../../../tests/fixtures/session/session-test-support";

const opening = (day: string): RecordRequest => ({ date: date(day), statement: statement(1000), commands: [start] });
const kept = (day: string): RecordRequest => ({ date: date(day), statement: statement(1000), commands: [keep] });

/** January saved, then December added before it by an older version of the app. */
async function insertedEarlier() {
  const made = world();
  const first = made.make();
  await first.connect();
  expect((await saved(first, january)).status).toBe("recorded");
  await first.idle();
  const original = first.state.ledger;
  const workbookId = first.state.workbook?.id ?? "";
  await insertedByOlderApp(made.google, workbookId, [opening("2025-12-31"), kept("2026-01-31")], "older-1");
  return { ...made, original, workbookId };
}

describe("earlier history and recovery through the session", () => {
  it("retains the earlier recovery option when a second insertion is undone", async () => {
    const { google, make, original, workbookId } = await insertedEarlier();
    const twice = [opening("2025-11-30"), kept("2025-12-31"), kept("2026-01-31")];
    await insertedByOlderApp(google, workbookId, twice, "older-2");
    const session = make();
    await session.connect();
    expect(session.state.ledger.snapshots).toHaveLength(3);
    expect(session.state.recoveryTarget).toBe("older-1");
    const recover = session.save.recoverRevision?.bind(session.save);
    if (recover === undefined) throw new Error("missing capability");
    const back = (target: string) =>
      recover(target, session.save.newCommandId(), session.state.ledger.revision, workbookId);
    expect((await back("older-1")).status).toBe("recorded");
    expect(session.state.recoveryTarget).toBe(original.revision);
    expect((await back(original.revision)).status).toBe("recorded");
    expect(session.state.ledger.snapshots.map((snapshot) => snapshot.date)).toEqual(["2026-01-31"]);
    await session.idle();
  });

  it("does not submit a review bound to a different workbook", async () => {
    const { google, make } = world();
    const session = make();
    await session.connect();
    await saved(session, january);
    const target = session.state.ledger.revision;
    await saved(session, february);
    await session.idle();
    const recover = session.save.recoverRevision?.bind(session.save);
    if (recover === undefined) throw new Error("missing capability");
    const requestsBefore = google.requests.length;
    const { revision } = session.state.ledger;
    expect((await recover(target, session.save.newCommandId(), revision, "another-workbook")).status).toBe("stale");
    expect((await session.save.check("some-command", "another-workbook")).status).toBe("cannot-tell");
    expect(google.requests.length).toBe(requestsBefore);
  });

  it("reads the inserted history and restores the prior revision, also after a later save", async () => {
    const { make, original, workbookId } = await insertedEarlier();
    const session = make();
    await session.connect();
    const recovery = session.save.recoverRevision?.bind(session.save);
    if (recovery === undefined) throw new Error("missing capability");
    expect(session.state.ledger.snapshots.map((snapshot) => snapshot.date)).toEqual(["2025-12-31", "2026-01-31"]);
    expect(session.state.recoveryTarget).toBe(original.revision);
    expect((await saved(session, february)).status).toBe("recorded");
    const reloaded = make();
    await reloaded.connect();
    expect(reloaded.state.recoveryTarget).toBe(original.revision);
    const restored = await recovery(
      original.revision,
      session.save.newCommandId(),
      session.state.ledger.revision,
      workbookId,
    );
    expect(restored.status).toBe("recorded");
    expect(session.state.ledger.snapshots).toEqual(original.snapshots);
    expect(session.state.recoveryTarget).toBeNull();
    await reloaded.idle();
    await session.idle();
  });

  it("keeps the earlier-history recovery option through a quiet renewal", async () => {
    const { make, log, original } = await insertedEarlier();
    const session = make();
    await session.connect();
    await session.idle();
    expect(session.state.recoveryTarget).toBe(original.revision);
    log.clock += 2 * 60 * 60 * 1000;
    expect(await session.renewFromGesture({ sync: false })).toBe(true);
    expect(session.state.recoveryTarget).toBe(original.revision);
  });

  it("retains an uncertain revision receipt across reload and blocks other portfolio writes", async () => {
    const { google, make } = world();
    const session = make();
    await session.connect();
    expect((await saved(session, january)).status).toBe("recorded");
    const target = session.state.ledger.revision;
    await saved(session, february);
    await session.idle();
    const recover = session.save.recoverRevision?.bind(session.save);
    if (recover === undefined) throw new Error("missing capability");
    const commandId = session.save.newCommandId();
    google.faults.push({ match: /:batchUpdate$/u, network: true, applyFirst: true });
    expect(
      (await recover(target, commandId, session.state.ledger.revision, session.state.workbook?.id ?? "")).status,
    ).toBe("unknown");
    const reloaded = make();
    expect(reloaded.state.pendingRevision).toBe(commandId);
    await reloaded.connect();
    expect(reloaded.state.pendingRevision).toBe(commandId);
    expect((await saved(reloaded, march)).status).toBe("not-saved");
    expect((await reloaded.save.check(commandId, reloaded.state.workbook?.id ?? "")).status).toBe("recorded");
    expect(reloaded.state.pendingRevision).toBeNull();
    expect((await saved(reloaded, march)).status).toBe("recorded");
    await reloaded.idle();
    await session.idle();
  });

  it("fences a delayed request before declaring it unrecorded and permits a later save", async () => {
    const { google, make } = world();
    let intercept = false;
    const delayed: { request?: Parameters<SessionDeps["rest"]>[0] } = {};
    const session = make({
      rest: async (request) => {
        if (intercept && request.body?.includes('"appendCells"')) {
          intercept = false;
          delayed.request = request;
          throw new Error("lost response");
        }
        return google.client(request);
      },
    });
    await session.connect();
    await saved(session, january);
    const target = session.state.ledger.revision;
    await saved(session, february);
    await session.idle();
    const recover = session.save.recoverRevision?.bind(session.save);
    if (recover === undefined) throw new Error("missing capability");
    const id = session.save.newCommandId();
    intercept = true;
    expect((await recover(target, id, session.state.ledger.revision, session.state.workbook?.id ?? "")).status).toBe(
      "unknown",
    );
    expect((await session.save.check(id, session.state.workbook?.id ?? "")).status).toBe("not-recorded");
    expect(session.state.pendingRevision).toBeNull();
    if (delayed.request === undefined) throw new Error("the delayed request was not captured");
    expect((await google.client(delayed.request)).status).toBe(200);
    expect((await session.save.check(id, session.state.workbook?.id ?? "")).status).toBe("not-recorded");
    expect((await saved(session, march)).status).toBe("recorded");
  });

  it("reconciles a lost fence response using its recorded receipt", async () => {
    const { google, make } = world();
    const session = make();
    await session.connect();
    await saved(session, january);
    const target = session.state.ledger.revision;
    await saved(session, february);
    await session.idle();
    const recover = session.save.recoverRevision?.bind(session.save);
    if (recover === undefined) throw new Error("missing capability");
    const id = session.save.newCommandId();
    google.faults.push({ match: /:batchUpdate$/u, network: true });
    expect((await recover(target, id, session.state.ledger.revision, session.state.workbook?.id ?? "")).status).toBe(
      "unknown",
    );
    google.faults.push({ match: /:batchUpdate$/u, network: true, applyFirst: true });
    expect((await session.save.check(id, session.state.workbook?.id ?? "")).status).toBe("cannot-tell");
    expect(session.state.pendingRevision).toBe(id);
    expect((await session.save.check(id, session.state.workbook?.id ?? "")).status).toBe("not-recorded");
    expect(session.state.pendingRevision).toBeNull();
    expect((await saved(session, march)).status).toBe("recorded");
  });
});
