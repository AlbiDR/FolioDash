import { describe, expect, it } from "vitest";
import type { FakeGoogle } from "../../../../../adapters/google/synthetic/fake-google";
import { memory, required, world } from "../../../../../../tests/fixtures/session/expense-save-support";
import { EXPENSE_LOG_TITLE, EXPENSE_VIEW_TITLE } from "../../../../../adapters/google/direct-expenses";
import { encodeExpenseBackup } from "../../../../../core/expenses/expense-history";
import type { Session } from "../session";
import { appendRaw, command } from "../../../../../../tests/fixtures/google-adapters/direct-expenses-support";

// Synthetic data only. What each save came to was recorded while a save still waited for the readable tab. Saying Saved
// first must leave the same records, the same one write, the same unresolved save and, once settled, the same tab. Only
// the two cases of a forgotten device differ, on purpose: the tab showed both days then, and now nothing more is sent
// for a device that was forgotten, so it shows one until the next save or organization.

interface Place {
  readonly google: FakeGoogle;
  readonly id: string;
  readonly session: Session;
}
/** What happens at one moment of a save. The two about the tab are its look at the tabs and its one write. */
interface Moments {
  readonly atAppend?: (place: Place) => void;
  readonly afterAppend?: (place: Place) => void;
  readonly atView?: (place: Place) => void;
  readonly afterView?: (place: Place) => void;
  readonly lose?: "append" | "append-answer" | "view" | "view-answer";
  /** The reads that follow the save's write are lost as well. */
  readonly darkAfterAppend?: boolean;
  readonly act?: (place: Place) => Promise<{ readonly status: string; readonly message?: string }>;
}

async function play(moments: Moments): Promise<string> {
  let armed = false;
  let dark = false;
  let sent = 0;
  const { google, make, day } = world(memory());
  const session = make(async (call) => {
    if (!armed) return google.client(call);
    if (dark && call.method === "GET") throw new Error("Synthetic outage");
    const append = call.method === "POST" && call.url.includes(":append");
    const view = call.method === "POST" && call.body?.includes(`"${EXPENSE_VIEW_TITLE}"`) === true;
    if (append) {
      sent++;
      moments.atAppend?.(place);
    }
    if (view) moments.atView?.(place);
    if ((append && moments.lose === "append") || (view && moments.lose === "view")) throw new Error("Synthetic loss");
    const answer = await google.client(call);
    if (append) {
      moments.afterAppend?.(place);
      dark = moments.darkAfterAppend === true;
    }
    if (view) moments.afterView?.(place);
    if ((append && moments.lose === "append-answer") || (view && moments.lose === "view-answer"))
      throw new Error("Synthetic loss");
    return answer;
  });
  await session.connect();
  await session.expenses.refresh();
  await session.expenses.save(day("2026-11-02"));
  await session.idle();
  const place = { google, id: required(session.state.workbook).id, session };
  armed = true;
  const outcome = await (moments.act ?? (() => session.expenses.save(day("2026-11-03"))))(place);
  await session.idle();
  const log = required(google.tab(place.id, EXPENSE_LOG_TITLE)).rows.slice(1);
  const view = google.tab(place.id, EXPENSE_VIEW_TITLE)?.rows ?? [];
  const { state } = session.expenses;
  return [
    outcome.status,
    `${String(log.length)} in the log`,
    `${String(sent)} sent`,
    `${String(state.commands.length)} on the device`,
    state.pending ? "unresolved" : "settled",
    `${String(view.filter((row) => typeof row[1] === "number").length)} in the tab`,
    `organization ${session.state.organization?.status ?? "unknown"}`,
    "message" in outcome ? (outcome.message ?? "") : "",
  ].join(" | ");
}

const refuseView = ({ google }: Place): void => {
  google.faults.push({ match: /:batchUpdate$/u, status: 429 });
};
const forget = ({ session }: Place): void => {
  session.forget();
};
const recreate = ({ google, id }: Place): void => {
  required(google.tab(id, EXPENSE_LOG_TITLE)).rows.length = 1;
};

const SCENARIOS: Readonly<Record<string, Moments>> = {
  "nothing unusual": {},
  "a correction of a saved day": {
    act: ({ session }) => {
      const [first] = session.expenses.state.days;
      return session.expenses.save({
        date: required(first).date,
        amounts: command("unused", "2026-11-02", null, [1, 2, 3, 4, 5]).amounts,
        expectedRevision: required(first).revision,
      });
    },
  },
  "another device saves the same day just before": {
    atAppend: ({ google, id }) => {
      appendRaw(google, id, command("other-device", "2026-11-03"));
    },
  },
  "another device saves another day before the read-back": {
    afterAppend: ({ google, id }) => {
      appendRaw(google, id, command("other-device", "2026-11-04"));
    },
  },
  "the request never arrives": { lose: "append" },
  "the answer is lost": { lose: "append-answer" },
  "the answer and the read-back are lost": { lose: "append-answer", darkAfterAppend: true },
  "the read-back is lost": { darkAfterAppend: true },
  "Google refuses the save": {
    atAppend: ({ google }) => {
      google.faults.push({ match: /:append$/u, status: 403 });
    },
  },
  "Google is missing known history at the read-back": {
    afterAppend: ({ google, id }) => {
      required(google.tab(id, EXPENSE_LOG_TITLE)).rows.splice(1, 1);
    },
  },
  "Google refuses the tab": { atView: refuseView },
  "the tab's request is lost": { lose: "view" },
  "the tab's answer is lost": { lose: "view-answer" },
  "access runs out before the tab": {
    atView: ({ google }) => {
      google.token = "a-newer-token";
    },
  },
  "the device is forgotten while the write is sent": { atAppend: forget },
  "the device is forgotten after the write": { afterAppend: forget },
  "a backup is restored": {
    act: (place) => {
      recreate(place);
      return place.session.expenses.restoreBackup(place.session.expenses.exportBackup());
    },
  },
  "a backup is restored and Google refuses the tab": {
    atView: refuseView,
    act: (place) => {
      recreate(place);
      return place.session.expenses.restoreBackup(place.session.expenses.exportBackup());
    },
  },
  "a backup with no change is restored": {
    act: ({ session }) => session.expenses.restoreBackup(session.expenses.exportBackup()),
  },
  "a backup that leaves out saved entries": {
    act: ({ session }) => session.expenses.restoreBackup(encodeExpenseBackup([])),
  },
};

describe("saving expenses comes to the recorded result once everything has settled", () => {
  it("whatever happens to Google, the sheet or the account meanwhile", async () => {
    const seen: Record<string, string> = {};
    for (const [name, moments] of Object.entries(SCENARIOS)) seen[name] = await play(moments);
    expect(seen).toMatchInlineSnapshot(`
      {
        "Google is missing known history at the read-back": "unknown | 1 in the log | 1 sent | 1 on the device | unresolved | 1 in the tab | organization current | Your sheet lacks corrections that this device has. The copy on this device and your save are kept. Check your sheet before you save again.",
        "Google refuses the save": "not-saved | 1 in the log | 1 sent | 1 on the device | settled | 1 in the tab | organization current | Google refused this save. What you entered is still here. Reconnect, then try again.",
        "Google refuses the tab": "saved | 2 in the log | 1 sent | 2 on the device | settled | 1 in the tab | organization pending | ",
        "a backup is restored": "saved | 1 in the log | 1 sent | 1 on the device | settled | 1 in the tab | organization current | ",
        "a backup is restored and Google refuses the tab": "saved | 1 in the log | 1 sent | 1 on the device | settled | 1 in the tab | organization pending | ",
        "a backup that leaves out saved entries": "not-saved | 1 in the log | 0 sent | 1 on the device | settled | 1 in the tab | organization current | This backup lacks corrections that this device has. Download a backup of your expenses as they are now before you choose which one to restore.",
        "a backup with no change is restored": "saved | 1 in the log | 0 sent | 1 on the device | settled | 1 in the tab | organization current | ",
        "a correction of a saved day": "saved | 2 in the log | 1 sent | 2 on the device | settled | 1 in the tab | organization current | ",
        "access runs out before the tab": "saved | 2 in the log | 1 sent | 2 on the device | settled | 1 in the tab | organization pending | ",
        "another device saves another day before the read-back": "saved | 3 in the log | 1 sent | 3 on the device | settled | 3 in the tab | organization current | ",
        "another device saves the same day just before": "conflict | 3 in the log | 1 sent | 3 on the device | settled | 1 in the tab | organization current | This day also changed on another device. Look at both versions before you choose the amounts.",
        "nothing unusual": "saved | 2 in the log | 1 sent | 2 on the device | settled | 2 in the tab | organization current | ",
        "the answer and the read-back are lost": "unknown | 2 in the log | 1 sent | 1 on the device | unresolved | 1 in the tab | organization current | The save could not be checked yet. Keep this page open and check again before you save anything else.",
        "the answer is lost": "saved | 2 in the log | 1 sent | 2 on the device | settled | 2 in the tab | organization current | ",
        "the device is forgotten after the write": "unknown | 2 in the log | 1 sent | 0 on the device | settled | 1 in the tab | organization unknown | The Google account changed during the save. Go back to the first one and check your sheet before you save again.",
        "the device is forgotten while the write is sent": "unknown | 2 in the log | 1 sent | 0 on the device | settled | 1 in the tab | organization unknown | The Google account changed during the save. Go back to the first one and check your sheet before you save again.",
        "the read-back is lost": "unknown | 2 in the log | 1 sent | 1 on the device | unresolved | 1 in the tab | organization current | The save could not be checked yet. Keep this page open and check again before you save anything else.",
        "the request never arrives": "unknown | 1 in the log | 1 sent | 1 on the device | unresolved | 1 in the tab | organization current | That save is not in your sheet yet. Keep these amounts here and check again. Do not save them a second time.",
        "the tab's answer is lost": "saved | 2 in the log | 1 sent | 2 on the device | settled | 2 in the tab | organization pending | ",
        "the tab's request is lost": "saved | 2 in the log | 1 sent | 2 on the device | settled | 1 in the tab | organization pending | ",
      }
    `);
  });
});
