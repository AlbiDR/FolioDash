import { describe, expect, it } from "vitest";
import { appendRaw, command, required } from "../../../../../../tests/fixtures/google-adapters/direct-expenses-support";
import { memory, world } from "../../../../../../tests/fixtures/session/expense-save-support";
import { EXPENSE_LOG_TITLE, EXPENSE_VIEW_TITLE } from "../../../../../adapters/google/direct-expenses";
import { createWorkbook } from "../../../../../adapters/google/google-workbook";
import type { RestClient } from "../../../../../adapters/google/rest";
import { ORGANIZATION_METADATA_KEY } from "../../../../../adapters/google/sheets-layout";
import { FakeGoogle } from "../../../../../adapters/google/synthetic/fake-google";
import { parseIsoDate } from "../../../../../core/values/iso-date";
import { ExpenseSession } from "../expense-session";
import { createExpenseCache } from "../../../../../adapters/browser/storage/expense-cache";

// Synthetic data only. Saved is said once Google has shown the record back; the readable tab is written after that.

type Call = Parameters<RestClient>[0];
const writesView = (call: Call): boolean =>
  call.method === "POST" && call.body?.includes(`"${EXPENSE_VIEW_TITLE}"`) === true;
const organizes = (call: Call): boolean => call.body?.includes(ORGANIZATION_METADATA_KEY) === true;

/** A connected session with one saved day whose requests can be held, each until it is let go. */
async function place() {
  const store = memory();
  const { google, make, day } = world(store);
  let holds: ((call: Call) => boolean) | null = null;
  const held: { readonly call: Call; readonly go: () => void }[] = [];
  const views: { readonly authorization: string | undefined; readonly url: string }[] = [];
  let running = 0;
  let most = 0;
  const session = make(async (call) => {
    if (holds?.(call) === true) await new Promise<void>((go) => held.push({ call, go }));
    if (!writesView(call)) return google.client(call);
    views.push({ authorization: call.headers["Authorization"], url: call.url });
    running++;
    most = Math.max(most, running);
    const answer = await google.client(call);
    await Promise.resolve();
    running--;
    return answer;
  });
  await session.connect();
  await session.expenses.refresh();
  await session.expenses.save(day("2026-11-02"));
  await session.idle();
  views.length = 0;
  const id = required(session.state.workbook).id;
  return {
    google,
    session,
    day,
    id,
    store,
    held,
    views,
    most: () => most,
    save: (date: string) => session.expenses.save(day(date)),
    /** Holds every request that matches from now on; with none, holds nothing more. */
    hold: (which: ((call: Call) => boolean) | null) => {
      holds = which;
    },
    /** Lets requests move until this many are held. */
    reach: async (count: number) => {
      for (let step = 0; step < 500 && held.length < count; step++) await Promise.resolve();
      expect(held).toHaveLength(count);
    },
    release: (index: number) => {
      required(held[index]).go();
    },
    /** How many days the readable tab shows. */
    shown: (workbook = id) =>
      (google.tab(workbook, EXPENSE_VIEW_TITLE)?.rows ?? []).filter((row) => typeof row[1] === "number").length,
  };
}

describe("Saved is said before the readable tab is written", () => {
  it("answers while the tab still waits, with the save settled on the device and nothing said of the tab", async () => {
    const { session, save, hold, reach, release, shown, store } = await place();
    hold(writesView);
    expect((await save("2026-11-03")).status).toBe("saved");
    await reach(1);
    expect(shown()).toBe(1);
    expect(session.expenses.state).toMatchObject({ pending: false, viewBehind: false, message: "" });
    expect(createExpenseCache(() => store).load()).toMatchObject({ pending: null });
    release(0);
    await session.idle();
    expect(shown()).toBe(2);
    expect(session.expenses.state.viewBehind).toBe(false);
  });

  it("never asks for new access, and uses the access and workbook of the save", async () => {
    const { google, session, save, views, id } = await place();
    const { token } = google;
    await save("2026-11-03");
    await session.idle();
    expect(views).toHaveLength(1);
    expect(required(views[0])).toMatchObject({ authorization: `Bearer ${token}` });
    expect(required(views[0]).url).toContain(id);
  });

  it("restores a backup in the same order, with one write of the tab", async () => {
    const { google, session, id, hold, reach, release, views, shown } = await place();
    const backup = session.expenses.exportBackup();
    required(google.tab(id, EXPENSE_LOG_TITLE)).rows.length = 1;
    required(google.tab(id, EXPENSE_VIEW_TITLE)).rows.length = 1;
    hold(writesView);
    expect((await session.expenses.restoreBackup(backup)).status).toBe("saved");
    expect(session.expenses.state.pending).toBe(false);
    await reach(1);
    expect(shown()).toBe(0);
    release(0);
    await session.idle();
    expect(shown()).toBe(1);
    expect(views).toHaveLength(1);
  });
});

describe("a save that is confirmed only by a later check", () => {
  it.each([
    ["the same day", "2026-11-03", "saved"],
    ["a different draft", "2026-11-04", "not-saved"],
  ])("still has the tab refreshed when the check comes with %s", async (_name, next, status) => {
    const { google, session, save, hold, shown } = await place();
    // Google takes the write, and then neither its answer nor the read-back arrives.
    hold((call) => {
      if (call.url.includes(":append"))
        google.faults.push(
          { match: /:append$/u, network: true, applyFirst: true },
          { match: /^GET .*\/values\//u, network: true },
          { match: /^GET .*\/values\//u, network: true },
        );
      return false;
    });
    expect((await save("2026-11-03")).status).toBe("unknown");
    await session.idle();
    expect(shown()).toBe(1);
    hold(null);
    expect((await save(next)).status).toBe(status);
    await session.idle();
    expect(shown()).toBe(2);
  });
});

describe("a save pressed while the readable tab is written", () => {
  it("goes ahead, and the tabs are written one at a time with the newest last", async () => {
    const { session, save, hold, reach, release, held, views, most, shown } = await place();
    hold(writesView);
    expect((await save("2026-11-03")).status).toBe("saved");
    await reach(1);
    expect((await save("2026-11-04")).status).toBe("saved");
    expect((await save("2026-11-05")).status).toBe("saved");
    for (let step = 0; step < 200; step++) await Promise.resolve();
    expect(held).toHaveLength(1);
    release(0);
    await reach(2);
    expect(shown()).toBe(2);
    release(1);
    await session.idle();
    // The two saves that came meanwhile share one write, which holds both.
    expect(views).toHaveLength(2);
    expect(most()).toBe(1);
    expect(shown()).toBe(4);
  });

  it("writes what is checked by then, so an entry another device added meanwhile is not taken out again", async () => {
    const { google, session, id, save, hold, reach, release, shown } = await place();
    hold(writesView);
    await save("2026-11-03");
    await reach(1);
    await save("2026-11-04");
    appendRaw(google, id, command("other-device", "2026-11-05"));
    await session.expenses.refresh();
    hold(null);
    release(0);
    await session.idle();
    expect(shown()).toBe(4);
  });

  it("does not write records whose last check failed, and says the tab is behind", async () => {
    const { google, session, id, save, hold, reach, release, views } = await place();
    hold(writesView);
    await save("2026-11-03");
    await reach(1);
    await save("2026-11-04");
    required(google.tab(id, EXPENSE_LOG_TITLE)).rows.splice(1, 1);
    await session.expenses.refresh();
    expect(session.expenses.state.ready).toBe(false);
    hold(null);
    release(0);
    for (let step = 0; step < 200; step++) await Promise.resolve();
    expect(views).toHaveLength(1);
    expect(session.expenses.state.viewBehind).toBe(true);
  });
});

describe("a readable tab that could not be written", () => {
  it("is organized again when its lost write lands after the refresh of a newer save", async () => {
    const { google, session, save, hold, reach, release, held, shown } = await place();
    hold(writesView);
    expect((await save("2026-11-03")).status).toBe("saved");
    await reach(1);
    expect((await save("2026-11-04")).status).toBe("saved");
    const behind: boolean[] = [];
    session.expenses.subscribe(() => behind.push(session.expenses.state.viewBehind));
    // The browser gives up on the first write, which Google applies only later. The second one is answered.
    google.faults.push({ match: /:batchUpdate$/u, network: true });
    hold(null);
    release(0);
    for (let step = 0; step < 400; step++) await Promise.resolve();
    expect(shown()).toBe(3);
    await google.client(required(held[0]).call);
    expect(shown()).toBe(2);
    await session.idle();
    expect(shown()).toBe(3);
    expect(session.state.organization?.status).toBe("current");
    // The newer refresh was still to come, so nobody was told that the tab is behind.
    expect(behind).not.toContain(true);
  });

  it("is told apart from the save, and cleared by the next one that is", async () => {
    const { google, session, save, shown } = await place();
    google.faults.push({ match: /:batchUpdate$/u, status: 429 });
    const seen: string[] = [];
    session.expenses.subscribe(() => {
      const { pending, message, viewBehind } = session.expenses.state;
      seen.push(`${String(pending)} ${message} ${String(viewBehind)}`);
    });
    expect((await save("2026-11-03")).status).toBe("saved");
    // The refresh is the only thing left; idle would also organize the workbook, which repairs the tab.
    for (let step = 0; step < 200; step++) await Promise.resolve();
    expect(session.expenses.state).toMatchObject({ pending: false, message: "", ready: true, viewBehind: true });
    expect(seen).toEqual(["false  false", "false  true"]);
    expect(session.state.organization).toEqual({
      status: "pending",
      message:
        "Your expense entry is saved. Its readable page in your sheet will be refreshed on the next connection or save.",
    });
    expect(shown()).toBe(1);
    expect((await save("2026-11-04")).status).toBe("saved");
    await session.idle();
    expect(session.expenses.state.viewBehind).toBe(false);
    expect(shown()).toBe(3);
  });

  it("is only behind when drawing it fails, and the save stays saved", async () => {
    const google = new FakeGoogle();
    const created = await createWorkbook(google.client, google.token);
    if (!created.ok) throw new Error("Synthetic workbook setup failed");
    let saving = true;
    const today = required(parseIsoDate("2026-11-05"));
    const session = new ExpenseSession({
      rest: google.client,
      newId: () => "synthetic",
      access: () => Promise.resolve({ ok: true, token: google.token, workbook: created.value }),
      today: () => {
        if (!saving) throw new Error("Synthetic failure while drawing");
        return today;
      },
    });
    await session.refresh();
    const outcome = session.save({ ...command("unused", "2026-11-03") });
    await Promise.resolve();
    await Promise.resolve();
    saving = false;
    expect((await outcome).status).toBe("saved");
    for (let step = 0; step < 50; step++) await Promise.resolve();
    expect(session.state).toMatchObject({ pending: false, viewBehind: true });
  });

  it("says nothing while a newer write is still to come", async () => {
    const { google, session, save, hold, reach, release } = await place();
    const told: boolean[] = [];
    session.expenses.subscribe(() => {
      told.push(session.expenses.state.viewBehind);
    });
    hold(writesView);
    await save("2026-11-03");
    await reach(1);
    await save("2026-11-04");
    google.faults.push({ match: /:batchUpdate$/u, status: 429 });
    hold(null);
    release(0);
    await session.idle();
    expect(told).not.toContain(true);
    expect(session.state.organization?.status).toBe("current");
  });
});

describe("an account, device or workbook that changes while the readable tab is written", () => {
  const listsTabs = (call: Call): boolean => call.method === "GET" && call.url.includes("gridProperties");

  it("sends no write for a forgotten device, and leaves nothing behind", async () => {
    const { session, save, hold, reach, release, held, views, store } = await place();
    hold(listsTabs);
    expect((await save("2026-11-03")).status).toBe("saved");
    await reach(1);
    session.forget();
    hold(null);
    held.forEach((_entry, index) => {
      release(index);
    });
    await session.idle();
    expect(views).toHaveLength(0);
    expect(session.expenses.state).toMatchObject({ days: [], commands: [], viewBehind: false });
    expect(session.state.organization).toBeUndefined();
    expect(createExpenseCache(() => store).load()).toBeNull();
  });

  it("writes nothing for a refresh that was still waiting for its turn", async () => {
    const { session, save, hold, reach, release, views } = await place();
    hold(writesView);
    await save("2026-11-03");
    await reach(1);
    await save("2026-11-04");
    session.forget();
    hold(null);
    release(0);
    await session.idle();
    expect(views).toHaveLength(1);
    expect(session.expenses.state.viewBehind).toBe(false);
  });

  it("gives up the old refreshes when the same workbook is connected again", async () => {
    const { session, save, hold, reach, release, held, views } = await place();
    hold(listsTabs);
    await save("2026-11-03");
    await reach(1);
    await save("2026-11-04");
    session.forget();
    hold(null);
    await session.connect();
    await session.expenses.refresh();
    expect(session.expenses.state.commands).toHaveLength(3);
    held.forEach((_entry, index) => {
      release(index);
    });
    for (let step = 0; step < 300; step++) await Promise.resolve();
    expect(views).toHaveLength(0);
    expect(session.expenses.state.viewBehind).toBe(false);
    await session.idle();
  });

  it("does not carry the old workbook's entries into another one", async () => {
    const { google, session, id, save, hold, reach, release, views, shown } = await place();
    hold(listsTabs);
    await save("2026-11-03");
    await reach(1);
    const other = await createWorkbook(google.client, google.token);
    if (!other.ok) throw new Error("Synthetic second workbook failed");
    session.expenses.prepareWorkbookRecovery(other.value.id);
    hold(null);
    release(0);
    for (let step = 0; step < 200; step++) await Promise.resolve();
    expect(views).toHaveLength(0);
    expect(shown(other.value.id)).toBe(0);
    expect(shown(id)).toBe(1);
    expect(session.expenses.state.viewBehind).toBe(false);
  });
});

describe("workbook organization and the refresh after a save take turns", () => {
  it("lets a refresh under way finish before organization reads the records", async () => {
    const { session, save, hold, reach, release, held, shown } = await place();
    hold(writesView);
    await save("2026-11-03");
    await reach(1);
    const organizing = session.tidySheet();
    for (let step = 0; step < 300; step++) await Promise.resolve();
    expect(held).toHaveLength(1);
    hold(null);
    release(0);
    expect((await organizing).status).toBe("tidied");
    expect(shown()).toBe(2);
  });

  it("writes the save after an organization that read the records before it", async () => {
    const { session, save, hold, reach, release, held, shown } = await place();
    hold(organizes);
    const organizing = session.tidySheet();
    await reach(1);
    expect((await save("2026-11-03")).status).toBe("saved");
    for (let step = 0; step < 300; step++) await Promise.resolve();
    expect(held).toHaveLength(1);
    expect(shown()).toBe(1);
    hold(null);
    release(0);
    expect((await organizing).status).toBe("tidied");
    for (let step = 0; step < 300; step++) await Promise.resolve();
    expect(shown()).toBe(2);
    await session.idle();
    expect(shown()).toBe(2);
  });

  it("drops a waiting refresh when organization already wrote everything known here, and more", async () => {
    const { google, session, id, save, hold, reach, release, views, shown } = await place();
    // Organization has its turn but has not read the expense records yet when the save is confirmed.
    hold((call) => call.method === "GET" && call.url.includes("_FolioDash%20ledger"));
    const organizing = session.tidySheet();
    await reach(1);
    expect((await save("2026-11-03")).status).toBe("saved");
    appendRaw(google, id, command("other-device", "2026-11-04"));
    hold(null);
    release(0);
    expect((await organizing).status).toBe("tidied");
    for (let step = 0; step < 300; step++) await Promise.resolve();
    expect(views).toHaveLength(1);
    expect(shown()).toBe(3);
  });

  it("organizes nothing when the account changed while it waited for its turn", async () => {
    const { google, session, save, hold, reach, release } = await place();
    hold(writesView);
    await save("2026-11-03");
    await reach(1);
    const organizing = session.tidySheet();
    for (let step = 0; step < 50; step++) await Promise.resolve();
    session.forget();
    hold(null);
    release(0);
    const calls = google.calls.length;
    expect(await organizing).toEqual({
      status: "failed",
      message: "The connected account changed before organization. No layout batch was submitted.",
    });
    // Only the write that was already on its way: nothing is even read with the old account's access.
    expect(google.calls.length - calls).toBe(1);
    expect(session.state.organization).toBeUndefined();
  });
});
