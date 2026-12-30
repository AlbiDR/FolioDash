import { describe, expect, it } from "vitest";
import { createWorkbook } from "../../../../../adapters/google/google-workbook";
import { EXPENSE_LOG_TITLE } from "../../../../../adapters/google/direct-expenses";
import { encodeExpenseBackup } from "../../../../../core/expenses/expense-history";
import { first, request, world } from "../../../../../../tests/fixtures/session/expense-session-test-support";
import { ExpenseSession } from "../expense-session";

type World = Awaited<ReturnType<typeof world>>;

/** Google takes the write, and then neither its answer nor any later read reaches the device. */
function loseTheAnswer({ google, setRest }: World, isWrite: (url: string, body: string) => boolean) {
  let lost = false;
  setRest(async (call) => {
    if (lost) throw new Error("Synthetic outage");
    const answer = await google.client(call);
    if (call.method === "POST" && isWrite(call.url, call.body ?? "")) {
      lost = true;
      throw new Error("Synthetic answer lost");
    }
    return answer;
  });
}
const saves = (url: string) => url.includes(":append");
const restores = (_url: string, body: string) => body.includes("foliodash.expenses");

/** The same device copy, with Google access refused. */
const signedOut = ({ google, boundCache }: World) =>
  new ExpenseSession({
    rest: google.client,
    cache: boundCache,
    newId: () => "unused",
    access: () => Promise.resolve({ ok: false, message: "Sign in with Google to check these records." }),
  });

describe("an unresolved expense save or recovery is never reported as not saved", () => {
  it("stays unknown when sign-in fails while the save is checked, and is confirmed later without a second write", async () => {
    const place = await world();
    const { google, session, make, setRest } = place;
    loseTheAnswer(place, saves);
    expect((await session.save(request)).status).toBe("unknown");
    const appends = google.callsMatching(/POST .*:append/u).length;
    const denied = signedOut(place);
    for (const attempt of [() => denied.checkPending(), () => denied.save(request)])
      expect(await attempt()).toEqual({
        status: "unknown",
        message: "Sign in with Google to check these records.",
      });
    expect(denied.state.pending).toBe(true);
    setRest(google.client);
    expect((await make().checkPending()).status).toBe("saved");
    expect(google.callsMatching(/POST .*:append/u)).toHaveLength(appends);
  });

  it("stays unknown when another spreadsheet is connected, and writes nothing there", async () => {
    const place = await world();
    const { google, session, setRest, setWorkbook, workbook } = place;
    loseTheAnswer(place, saves);
    expect((await session.save(request)).status).toBe("unknown");
    setRest(google.client);
    const other = await createWorkbook(google.client, google.token);
    if (!other.ok) throw new Error("Synthetic workbook setup failed");
    setWorkbook({ ...other.value, id: `${other.value.id}-other` });
    const writes = google.callsMatching(/POST/u).length;
    expect((await session.save(request)).status).toBe("unknown");
    expect(session.state.pending).toBe(true);
    expect(google.callsMatching(/POST/u)).toHaveLength(writes);
    setWorkbook(workbook);
    expect((await session.checkPending()).status).toBe("saved");
  });

  it("stays unknown when a different draft is saved while the earlier save still cannot be checked", async () => {
    const place = await world();
    loseTheAnswer(place, saves);
    expect((await place.session.save(request)).status).toBe("unknown");
    const different = { ...request, amounts: [200, 500, 0, 0, 0] as unknown as typeof request.amounts };
    expect((await place.session.save(different)).status).toBe("unknown");
    expect(place.session.state.pending).toBe(true);
  });

  it("stays unknown when sign-in fails while the recovery is checked", async () => {
    const place = await world();
    loseTheAnswer(place, restores);
    expect((await place.session.restoreBackup(encodeExpenseBackup([first]))).status).toBe("unknown");
    const denied = signedOut(place);
    expect((await denied.checkPending()).status).toBe("unknown");
    expect(denied.state.pending).toBe(true);
    place.setRest(place.google.client);
    expect((await place.make().checkPending()).status).toBe("saved");
  });

  it("stays unknown when Google accepted the recovery but its records cannot be read back", async () => {
    const place = await world();
    const { google, session, setRest, workbook, boundCache } = place;
    let damaged = false;
    setRest(async (call) => {
      const answer = await google.client(call);
      if (call.method === "POST" && restores(call.url, call.body ?? "") && !damaged) {
        damaged = true;
        google.tab(workbook.id, EXPENSE_LOG_TITLE)?.rows.push(["Synthetic damage"]);
      }
      return answer;
    });
    const text = encodeExpenseBackup([first]);
    expect(await session.restoreBackup(text)).toEqual({
      status: "unknown",
      message: "The restore of your expenses could not be confirmed. Keep your backup and check before you try again.",
    });
    expect(damaged).toBe(true);
    expect(boundCache.load()?.pendingRestore).toBe(text);
    google.tab(workbook.id, EXPENSE_LOG_TITLE)?.rows.pop();
    expect((await session.checkPending()).status).toBe("saved");
  });

  it("sends nothing when a check finds no earlier save left on this device", async () => {
    const place = await world();
    const { google, session, setRest } = place;
    // The save never reaches Google, and the device is then forgotten and connected again.
    setRest(async (call) => {
      if (call.method === "POST" && saves(call.url)) throw new Error("Synthetic outage");
      return google.client(call);
    });
    await session.save(request);
    setRest(google.client);
    session.forget();
    await session.refresh();
    const writes = google.callsMatching(/POST/u).length;
    expect(await session.save(request, true)).toEqual({
      status: "not-saved",
      message: "No earlier save is waiting to be checked.",
    });
    expect(google.callsMatching(/POST/u)).toHaveLength(writes);
    expect((await session.save(request)).status).toBe("saved");
  });

  it("still says not saved when nothing is unresolved", async () => {
    expect((await signedOut(await world()).save(request)).status).toBe("not-saved");
  });
});
