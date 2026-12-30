import { afterEach, describe, expect, it, vi } from "vitest";
import type { DemoSituation } from "./demo-situations";
import { openDemoAccount } from "./demo-account";
import { demoLedger, demoStatements } from "./demo-portfolio";

const AT_ONCE = { answer: 0, signIn: 0 };

/** Anything that would leave the demo: the network, and what this browser keeps. */
function guardTheRealWorld() {
  const reached = vi.fn();
  const store = new Proxy(
    {},
    {
      get:
        (_, name) =>
        (...values: unknown[]) =>
          reached(name, ...values) as unknown,
    },
  );
  vi.stubGlobal("fetch", reached);
  vi.stubGlobal("window", { localStorage: store, sessionStorage: store });
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", store);
  return reached;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

// Each test makes a whole account of five years, checks included, which takes seconds beside the rest of the suite.
describe("the demo account", { timeout: 30_000 }, () => {
  it("opens connected, with the sample history, expenses and checkpoints saved in its sheet", async () => {
    const session = await openDemoAccount("settled", AT_ONCE);
    expect(session.state).toMatchObject({ mode: "online", sheet: "ok" });
    expect(session.state.ledger.snapshots.map((entry) => entry.date)).toEqual(
      demoLedger("typical").snapshots.map((entry) => entry.date),
    );
    await session.expenses.refresh();
    await session.checkpoints.refresh();
    expect(session.expenses.state.days.length).toBeGreaterThan(100);
    expect(session.checkpoints.state.active.length).toBeGreaterThan(1);
    expect(await session.verifyHistory()).toMatchObject({ status: "checked" });
    await session.checkFolder();
    expect(session.state.folder?.status).toBe("inside");
    await session.idle();
    expect(session.state.archive).toMatchObject({ status: "ready", waiting: 0 });
  });

  it("has a backup from each week, and goes back to one and forward again", async () => {
    const session = await openDemoAccount("settled", AT_ONCE);
    await session.idle();
    const saved = session.state.ledger;
    const place = session.state.backups;
    const backups = place?.status === "kept" ? place.backups : [];
    expect(backups.map((entry) => saved.snapshots.length - entry.statements)).toEqual([0, 1, 2]);
    expect(await session.restoreBackup(backups[2]?.id ?? "")).toEqual({
      status: "restored",
      statements: saved.snapshots.length - 2,
    });
    const after = session.state.backups;
    const aside = after?.status === "kept" ? after.backups.find((entry) => entry.kind === "aside") : undefined;
    expect((await session.restoreBackup(aside?.id ?? "")).status).toBe("restored");
    expect(session.state.ledger).toEqual(saved);
  });

  it("collects made-up prices for its own funds once any key is given", async () => {
    const reached = guardTheRealWorld();
    const session = await openDemoAccount("settled", AT_ONCE);
    await session.idle();
    expect(session.state.prices).toEqual({ status: "off", kept: false });
    expect(await session.addPriceKey("any-key-will-do")).toEqual({ status: "on" });
    await session.idle();
    const place = session.state.prices;
    const funds = place?.status === "on" ? place.funds : [];
    expect(funds.length).toBeGreaterThan(3);
    expect(new Set(funds.map(({ state }) => state))).toEqual(new Set(["used"]));
    expect(place).not.toHaveProperty("problem");
    expect(reached).not.toHaveBeenCalled();
  });

  it.each(["settled", "older", "folders"] as const)(
    "opens %s with market prices on when it is given a key",
    async (id) => {
      const reached = guardTheRealWorld();
      const session = await openDemoAccount(id, AT_ONCE, "123456789");
      const place = session.state.prices;
      expect(place?.status === "on" && new Set(place.funds.map(({ state }) => state))).toEqual(new Set(["used"]));
      expect(place).not.toHaveProperty("problem");
      expect(place).not.toHaveProperty("filling");
      expect(reached).not.toHaveBeenCalled();
    },
  );

  it("deletes its latest statement and records it again", async () => {
    const session = await openDemoAccount("settled", AT_ONCE);
    const latest = demoStatements("typical").at(-1);
    if (latest === undefined || session.save.revise === undefined)
      throw new Error("The demo has no statement to change.");
    const saved = session.state.ledger.snapshots.length;
    const removed = await session.save.revise(
      { kind: "remove", of: latest.date },
      "remove-1",
      session.state.ledger.revision,
    );
    expect(removed.status).toBe("recorded");
    expect(session.state.ledger.snapshots).toHaveLength(saved - 1);
    const recorded = await session.save.record(latest, "record-1", session.state.ledger.revision);
    expect(recorded.status).toBe("recorded");
    expect(session.state.ledger.snapshots.at(-1)?.date).toBe(latest.date);
  });

  it("puts an older sheet in its folder when it is organized", async () => {
    const session = await openDemoAccount("older", AT_ONCE);
    await session.checkFolder();
    expect(session.state.folder?.status).not.toBe("inside");
    await session.idle();
    expect(session.state.archive?.status).toBe("none");
    expect(session.state.backups?.status).toBe("none");
    expect(await session.tidySheet()).toMatchObject({ status: "tidied", backup: { status: "kept", made: true } });
    expect(session.state.folder?.status).toBe("inside");
    expect(session.state.archive).toMatchObject({ status: "ready", waiting: 0 });
    // Its old bank tabs are still there, until the person ticks that they may go.
    const tabs = session.state.bankTabs ?? 0;
    expect(tabs).toBe(demoStatements("typical").length);
    expect(await session.tidySheet({ removeBankTabs: true })).toMatchObject({
      bankTabs: { status: "removed", removed: tabs, kept: [] },
    });
    expect(session.state.bankTabs).toBe(0);
    expect(await session.verifyHistory()).toMatchObject({
      status: "checked",
      report: { differing: [], unreadable: [] },
    });
  });

  it("offers two folders to choose from", async () => {
    const session = await openDemoAccount("folders", AT_ONCE);
    await session.checkFolder();
    expect(session.state.folder?.status).toBe("several");
    // The archive waits for the choice, and then follows by itself.
    const [first] = session.state.folder?.status === "several" ? session.state.folder.folders : [];
    expect(await session.tidySheet()).toMatchObject({ folder: { status: "several" } });
    expect(session.state.archive?.status).not.toBe("ready");
    await session.placeInFolder(first?.id);
    await session.idle();
    expect(session.state.archive).toMatchObject({ status: "ready", waiting: 0 });
  });

  it("starts a new account from nothing", async () => {
    const session = await openDemoAccount("new", AT_ONCE);
    expect(session.state.mode).toBe("signed-out");
    expect((await session.connect()).status).toBe("connected");
    expect(session.state.ledger.snapshots).toHaveLength(0);
  });

  it("opens from the saved copy when Google cannot be reached", async () => {
    const session = await openDemoAccount("offline", AT_ONCE);
    expect(session.state).toMatchObject({ mode: "device-copy", connection: "offline" });
    expect(session.state.ledger.snapshots.length).toBeGreaterThan(10);
  });

  it.each<DemoSituation>(["settled", "older", "folders", "new", "offline"])(
    "never reaches the network or this browser's storage: %s",
    async (situation) => {
      const reached = guardTheRealWorld();
      const session = await openDemoAccount(situation, AT_ONCE);
      await session.connect();
      await session.checkFolder();
      await session.tidySheet();
      await session.idle();
      session.forget();
      await session.connect();
      expect(reached).not.toHaveBeenCalled();
    },
  );
});
