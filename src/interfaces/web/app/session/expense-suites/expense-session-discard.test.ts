import { describe, expect, it } from "vitest";
import type { RestClient } from "../../../../../adapters/google/rest";
import type { FakeGoogle } from "../../../../../adapters/google/synthetic/fake-google";
import { request, world } from "../../../../../../tests/fixtures/session/expense-session-test-support";

// Synthetic data only.

/** The append request never reaches Google; later reads work, so Google keeps answering that the save is not there. */
function appendLostOnTheWay(google: FakeGoogle): RestClient {
  return async (call) => {
    if (call.method === "POST" && call.url.includes(":append")) throw new Error("Synthetic request lost before Google");
    return google.client(call);
  };
}

/** The append reaches Google, but its answer is lost on the way back. */
function answerLostOnTheWayBack(google: FakeGoogle): RestClient {
  return async (call) => {
    const answer = await google.client(call);
    if (call.method === "POST" && call.url.includes(":append")) throw new Error("Synthetic acknowledgement lost");
    return answer;
  };
}

describe("discarding an unresolved expense save", () => {
  it("releases a save Google never received, returns its amounts, and lets the day be saved again", async () => {
    const { google, session, setRest, boundCache } = await world();
    setRest(appendLostOnTheWay(google));
    expect((await session.save(request)).status).toBe("unknown");
    // Before the discard existed this was a dead end: every check answered unknown and the device stayed blocked.
    expect((await session.checkPending()).status).toBe("unknown");
    expect(session.state.pending).toBe(true);

    const outcome = await session.discardPending();
    expect(outcome).toMatchObject({ status: "discarded", date: request.date, amounts: request.amounts });
    expect(session.state.pending).toBe(false);
    expect(boundCache.load()?.pending ?? null).toBeNull();

    setRest(google.client);
    expect((await session.save(request)).status).toBe("saved");
    expect(session.state.commands).toHaveLength(1);
  });

  it("keeps a save that Google did receive, so it is confirmed rather than discarded", async () => {
    const { google, session, setRest } = await world();
    // The append lands but its answer is lost, and the read-back fails too, so the save stays unresolved.
    let appended = false;
    setRest(async (call) => {
      if (appended && call.method === "GET") throw new Error("Synthetic read outage");
      appended ||= call.method === "POST" && call.url.includes(":append");
      return answerLostOnTheWayBack(google)(call);
    });
    expect((await session.save(request)).status).toBe("unknown");
    setRest(google.client);
    const outcome = await session.discardPending();
    expect(outcome.status === "kept" && outcome.message).toContain("holds the original save");
    expect(session.state.pending).toBe(true);
    expect((await session.checkPending()).status).toBe("saved");
  });

  it("keeps the save when Google cannot be read, and refuses when nothing is unresolved", async () => {
    const { google, session, setRest } = await world();
    expect(await session.discardPending()).toMatchObject({ status: "kept" });
    setRest(appendLostOnTheWay(google));
    expect((await session.save(request)).status).toBe("unknown");
    setRest(async (call) => {
      if (call.method === "GET") throw new Error("Synthetic read outage");
      return google.client(call);
    });
    expect(await session.discardPending()).toMatchObject({ status: "kept" });
    expect(session.state.pending).toBe(true);
  });
});
