import { expect, it } from "vitest";
import type { SessionState } from "../../../applications/session/session-model";
import type { OverviewModel } from "../features/overview/model/overview-model";
import { fullWords, stagesOf } from "../shared/ui/words/length-stages";
import { demoNoticeFor, sourceOf, titleOf } from "./app-model";
import type { Route } from "./routes";

const session = (fields: Partial<SessionState>): SessionState => ({ mode: "online", ...fields }) as SessionState;

it("shows no status while all is well, in the demo, or during a quick renewal", () => {
  expect(sourceOf(session({ mode: "signed-out" }), true)).toBeNull();
  expect(sourceOf(session({ connection: "connected" }), false)).toBeNull();
  expect(sourceOf(session({ connection: "renewing" }), false)).toBeNull();
  expect(sourceOf(session({}), false)).toBeNull();
});

it("names each state that asks something of the person, and its short word is part of the sentence", () => {
  const states = [
    sourceOf(session({ connection: "connected" }), true),
    sourceOf(session({ connection: "waiting" }), false),
    sourceOf(session({ connection: "reconnect" }), false),
    sourceOf(session({ connection: "offline" }), false),
  ];
  expect(states.map((state) => fullWords(state ?? ""))).toEqual([
    "Sheet needs attention",
    "Saved on this device · tap to sync",
    "Reconnect with Google",
    "Google unavailable · device copy",
  ]);
  for (const state of states) {
    const [full = "", short] = stagesOf(state ?? "").map((words) => words.toLowerCase());
    expect(full).toContain(short);
  }
});

it("words the sample notice for every screen, offering to connect everywhere but the connection screen", () => {
  const names: Route["name"][] = [
    "overview",
    "fund",
    "reports",
    "report",
    "checkpoints",
    "expenses",
    "activity",
    "import",
    "history",
    "connection",
  ];
  const notices = names.map((name) => demoNoticeFor({ name, isin: "XX0000000000", month: "2026-12" }));
  expect(new Set(notices.map((notice) => notice.thing)).size).toBe(names.length);
  expect(notices.filter((notice) => !notice.offersConnect).map((notice) => notice.thing)).toEqual(["connection"]);
  expect(notices.filter((notice) => notice.keptNote !== undefined).map((notice) => notice.thing)).toEqual(["import"]);
});

it("titles a fund page with the fund's name, and an unknown fund plainly", () => {
  const model = {
    funds: [{ isin: "XX0000000001", name: "Sample Fund" }],
  } as unknown as OverviewModel;
  expect(titleOf({ name: "fund", isin: "XX0000000001" }, model)).toBe("Sample Fund");
  expect(titleOf({ name: "fund", isin: "XX0000000002" }, model)).toBe("Fund");
  expect(titleOf({ name: "report", month: "2026-12" }, model)).toEqual(["December 2026", "Dec 2026"]);
  expect(titleOf({ name: "overview" }, model)).not.toBe("");
});
