import { describe, expect, it } from "vitest";
import type { SessionState } from "../../../../applications/session/session-model";
import { oneMonth } from "../../../../../tests/fixtures/saves/outcomes";
import { EMPTY_LEDGER } from "../../../../core/portfolio/ledger";
import { describeSafety } from "./safety-text";

const NOW = 1_700_000_000_000;
const HOUR = 3_600_000;
const FINE: SessionState = {
  mode: "online",
  connection: "connected",
  ledger: oneMonth(),
  workbook: { id: "synthetic-workbook", url: "https://example.test/synthetic" },
  syncedAt: NOW - 2 * 60_000,
  sheet: "ok",
  trailingRows: 0,
};
const answer = (change: Partial<SessionState>, canRestore = false) =>
  describeSafety({ ...FINE, ...change }, NOW, canRestore);

describe("describeSafety", () => {
  it("says that all is well only after a check that passed", () => {
    expect(answer({})).toEqual({
      tone: "fine",
      answer: "Yes, saved and checked",
      more: "Every record passed its checks, 2 minutes ago.",
      action: "sync",
    });
    expect(answer({ trailingRows: 1 }).more).toBe(
      "Every record passed its checks, 2 minutes ago. 1 unfinished row is left out.",
    );
    expect(answer({ trailingRows: 2 }).more).toContain("2 unfinished rows are left out.");
    const less: readonly Partial<SessionState>[] = [
      { sheet: "unchecked" },
      { mode: "device-copy" },
      { syncedAt: null },
      { connection: "renewing" },
      { connection: "waiting" },
      { connection: "offline" },
      { connection: "reconnect" },
      { sheet: "damaged" },
      { sheet: "missing" },
    ];
    for (const change of less) expect(answer(change).tone).not.toBe("fine");
  });

  it("says how old the copy is, and never that an unchecked one is safe", () => {
    const old = { syncedAt: NOW - 3 * HOUR };
    expect(answer({ ...old, connection: "reconnect" })).toEqual({
      tone: "know",
      answer: "Yes, as of 3 hours ago",
      more: "You are seeing the copy on this device. Reconnect to look for anything newer.",
      action: "reconnect",
    });
    expect(answer({ ...old, connection: "offline" }).more).toMatch(/^Google cannot be reached\./u);
    expect(answer({ ...old, connection: "waiting" }).more).toContain("next tap");
    expect(answer({ ...old, connection: "renewing" }).more).toContain("Renewing");
    expect(answer({ syncedAt: null, sheet: "unchecked" }).answer).toBe("Not checked yet");
  });

  it("puts a sheet that cannot be used before the state of the connection", () => {
    expect(answer({ sheet: "missing", connection: "offline" }, true)).toEqual({
      tone: "act",
      answer: "Your sheet needs restoring",
      more: "Google cannot open it. This device still has 1 statement, and nothing is written until you agree.",
      action: "restore",
    });
    expect(answer({ sheet: "emptied", ledger: EMPTY_LEDGER }, true).more).toBe(
      "It is empty. This device still has your work expense history, and nothing is written until you agree.",
    );
    expect(answer({ sheet: "missing" }).answer).toBe("Your sheet cannot be opened");
    expect(answer({ sheet: "emptied" }).answer).toBe("Your sheet is empty");
    for (const sheet of ["damaged", "update-required", "not-a-ledger"] as const)
      expect(answer({ sheet })).toMatchObject({ tone: "act", action: "sync" });
  });

  it("offers a way in before anything is connected", () => {
    expect(answer({ mode: "signed-out", workbook: null })).toMatchObject({ tone: "know", action: "connect" });
  });
});
