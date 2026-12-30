import { describe, expect, it } from "vitest";
import { CHECKPOINT_LOG_TITLE, appendCheckpoint, checkCheckpoint } from "../direct-checkpoints";
import { EXPENSE_LOG_TITLE, checkExpense, saveExpense } from "../direct-expenses";
import type { RestClient } from "../rest";
import type { FakeGoogle } from "../synthetic/fake-google";
import { command, required, setup } from "../../../../tests/fixtures/google-adapters/direct-expenses-support";
import { canonicalJson } from "../../../core/integrity/canonical-json";
import { sha256Hex } from "../../../core/integrity/sha256";
import { type CheckpointCommand, parseCheckpointHistory } from "../../../core/portfolio/checkpoints";
import { parseIsoDate } from "../../../core/values/iso-date";

// Synthetic data only. What each save came to was recorded with the rows still read after the workbook's description,
// one request at a time. Asking for both at once must give the same answer, the same rows and the same one write.

const TODAY = required(parseIsoDate("2026-11-16"));
const checkpoint = (id: string, date = "2026-11-14"): CheckpointCommand => {
  const history = parseCheckpointHistory([{ id, kind: "add", date, cents: 100_000, note: "" }]);
  return required(history?.commands[0]);
};
const cellsOf = (payload: unknown): string[] => {
  const text = canonicalJson(payload);
  return ["1", text, sha256Hex(text)];
};

interface Told {
  readonly status: string;
  readonly message?: string;
}
/** One of the two logs that `readLog` serves, with a first command in it and a second one to save. */
interface Log {
  readonly name: "expenses" | "checkpoints";
  readonly title: string;
  readonly other: unknown;
  readonly begin: (google: FakeGoogle, id: string) => Promise<unknown>;
  readonly save: (rest: RestClient, token: string, id: string, alive: () => boolean) => Promise<Told>;
  readonly check: (rest: RestClient, token: string, id: string) => Promise<Told>;
}
const LOGS: readonly Log[] = [
  {
    name: "expenses",
    title: EXPENSE_LOG_TITLE,
    other: command("entry-other-device", "2026-11-05"),
    begin: (google, id) => saveExpense(google.client, google.token, id, command("entry-first", "2026-11-03")),
    save: (rest, token, id, alive) => saveExpense(rest, token, id, command("entry-second"), true, undefined, alive),
    check: (rest, token, id) => checkExpense(rest, token, id, command("entry-second")),
  },
  {
    name: "checkpoints",
    title: CHECKPOINT_LOG_TITLE,
    other: checkpoint("entry-other-device", "2026-11-12"),
    begin: (google, id) =>
      appendCheckpoint(google.client, google.token, id, checkpoint("entry-first", "2026-11-13"), TODAY),
    save: (rest, token, id, alive) =>
      appendCheckpoint(rest, token, id, checkpoint("entry-second"), TODAY, true, [], alive),
    check: (rest, token, id) => checkCheckpoint(rest, token, id, checkpoint("entry-second")),
  },
];

/** What happens to the workbook or the connection at one moment of a save. */
interface Moments {
  readonly before?: (place: Place) => void;
  readonly atAppend?: (place: Place) => void;
  readonly afterAppend?: (place: Place) => void;
  readonly loseAnswer?: boolean;
  readonly loseRequest?: boolean;
  readonly forget?: "at-first-read";
}
interface Place {
  readonly google: FakeGoogle;
  readonly id: string;
  readonly log: Log;
}
const rename = ({ google, id, log }: Place, title = "Renamed by hand"): void => {
  const tabs = required(google.workbooks.get(id));
  const tab = required(tabs.get(log.title));
  tabs.delete(log.title);
  tabs.set(title, tab);
};
/** The records tab renamed, and a plain copy of its first rows left under its old name. */
const swap = (place: Place): void => {
  const tabs = required(place.google.workbooks.get(place.id));
  const old = required(tabs.get(place.log.title));
  rename(place);
  tabs.set(place.log.title, { ...old, id: 9_999, developerMetadata: [], rows: old.rows.slice(0, 2) });
};
const remove = ({ google, id, log }: Place): void => {
  required(google.workbooks.get(id)).delete(log.title);
};
const damage = ({ google, id, log }: Place): void => {
  required(required(google.tab(id, log.title)).rows[1])[2] = "wrong";
};
const otherDevice = ({ google, id, log }: Place): void => {
  required(google.tab(id, log.title)).rows.push(cellsOf(log.other));
};
const expire = ({ google }: Place): void => {
  google.token = "a-newer-token";
};

async function play(log: Log, moments: Moments) {
  const { google, id } = await setup();
  await log.begin(google, id);
  const place = { google, id, log };
  const { token } = google;
  let alive = true;
  let appends = 0;
  moments.before?.(place);
  const rest: RestClient = async (call) => {
    if (call.method !== "POST" || !call.url.includes(":append")) {
      const answer = await google.client(call);
      if (moments.forget === "at-first-read") alive = false;
      return answer;
    }
    appends++;
    moments.atAppend?.(place);
    if (moments.loseRequest === true) throw new Error("Synthetic request lost");
    const answer = await google.client(call);
    moments.afterAppend?.(place);
    if (moments.loseAnswer === true) throw new Error("Synthetic answer lost");
    return answer;
  };
  const outcome = await log.save(rest, token, id, () => alive);
  const holder = [...required(google.workbooks.get(id)).values()].find((tab) =>
    tab.developerMetadata.some((marker) => String(marker["metadataValue"]).includes("records")),
  );
  const held = (holder?.rows ?? [])
    .slice(1)
    .map((cells) => (JSON.parse(String(cells[1])) as { readonly id: string }).id.replace("entry-", ""));
  const checked = (await log.check(google.client, google.token, id)).status;
  return [
    `${outcome.status}, then ${checked}`,
    `holds ${held.join(" ") || "nothing"}`,
    `${String(appends)} sent`,
    outcome.message ?? "",
  ].join(" | ");
}

const SCENARIOS: Readonly<Record<string, Moments>> = {
  "nothing unusual": {},
  "another device saved before": { before: otherDevice },
  "another device saves just before the write": { atAppend: otherDevice },
  "another device saves before the read-back": { afterAppend: otherDevice },
  "the tab was renamed before": { before: rename },
  "the tab is renamed before the read-back": { afterAppend: rename },
  "the tab was swapped for a copy before": { before: swap },
  "the tab is swapped for a copy before the read-back": { afterAppend: swap },
  "the tab was deleted before": { before: remove },
  "the tab is deleted before the read-back": { afterAppend: remove },
  "a row was damaged before": { before: damage },
  "a row is damaged before the read-back": { afterAppend: damage },
  "access ran out before": { before: expire },
  "access runs out at the write": { atAppend: expire },
  "access runs out before the read-back": { afterAppend: expire },
  "the write never arrives": { loseRequest: true },
  "the write's answer is lost": { loseAnswer: true },
  "the write's answer is lost and the tab is renamed": { loseAnswer: true, afterAppend: rename },
  "the device is forgotten while the log is read": { forget: "at-first-read" },
};

async function playAll(log: Log): Promise<Record<string, string>> {
  const seen: Record<string, string> = {};
  for (const [name, moments] of Object.entries(SCENARIOS)) seen[name] = await play(log, moments);
  return seen;
}

describe("saving to a log comes to the recorded answer, rows and writes, whatever happens to the sheet meanwhile", () => {
  it("for expenses", async () => {
    expect(await playAll(required(LOGS[0]))).toMatchInlineSnapshot(`
      {
        "a row is damaged before the read-back": "unknown, then unknown | holds first second | 1 sent | The save could not be checked yet. Keep this page open and check again before you save anything else.",
        "a row was damaged before": "not-saved, then unknown | holds first | 0 sent | The work expenses in your sheet failed their checks, or their tab is missing. Nothing was changed. Keep your backup and look at Your data.",
        "access ran out before": "not-saved, then unknown | holds first | 0 sent | Your work expenses could not be checked with Google. Nothing on this device was changed.",
        "access runs out at the write": "not-saved, then unknown | holds first | 1 sent | Google refused this save. What you entered is still here. Reconnect, then try again.",
        "access runs out before the read-back": "unknown, then saved | holds first second | 1 sent | The save could not be checked yet. Keep this page open and check again before you save anything else.",
        "another device saved before": "saved, then saved | holds first other-device second | 1 sent | ",
        "another device saves before the read-back": "saved, then saved | holds first second other-device | 1 sent | ",
        "another device saves just before the write": "saved, then saved | holds first other-device second | 1 sent | ",
        "nothing unusual": "saved, then saved | holds first second | 1 sent | ",
        "the device is forgotten while the log is read": "cancelled, then unknown | holds first | 0 sent | ",
        "the tab is deleted before the read-back": "unknown, then unknown | holds nothing | 1 sent | The save could not be checked yet. Keep this page open and check again before you save anything else.",
        "the tab is renamed before the read-back": "saved, then saved | holds first second | 1 sent | ",
        "the tab is swapped for a copy before the read-back": "saved, then saved | holds first second | 1 sent | ",
        "the tab was deleted before": "not-saved, then unknown | holds nothing | 0 sent | The work expenses in your sheet failed their checks, or their tab is missing. Nothing was changed. Keep your backup and look at Your data.",
        "the tab was renamed before": "saved, then saved | holds first second | 1 sent | ",
        "the tab was swapped for a copy before": "saved, then saved | holds first second | 1 sent | ",
        "the write never arrives": "unknown, then unknown | holds first | 1 sent | That save is not in your sheet yet. Keep these amounts here and check again. Do not save them a second time.",
        "the write's answer is lost": "saved, then saved | holds first second | 1 sent | ",
        "the write's answer is lost and the tab is renamed": "saved, then saved | holds first second | 1 sent | ",
      }
    `);
  });
  it("for checkpoints", async () => {
    expect(await playAll(required(LOGS[1]))).toMatchInlineSnapshot(`
      {
        "a row is damaged before the read-back": "unknown, then unknown | holds first second | 1 sent | The save could not be checked yet. Keep this page open and check again before you save anything else.",
        "a row was damaged before": "not-submitted, then unknown | holds first | 0 sent | The checkpoints in your sheet failed their checks, or their tab is missing. Nothing was changed. The copy on this device is kept.",
        "access ran out before": "not-submitted, then unknown | holds first | 0 sent | Your checkpoints could not be checked with Google. Nothing on this device was changed.",
        "access runs out at the write": "not-submitted, then unknown | holds first | 1 sent | Google refused this save. What you entered is still here. Reconnect, then try again.",
        "access runs out before the read-back": "unknown, then saved | holds first second | 1 sent | The save could not be checked yet. Keep this page open and check again before you save anything else.",
        "another device saved before": "saved, then saved | holds first other-device second | 1 sent | ",
        "another device saves before the read-back": "saved, then saved | holds first second other-device | 1 sent | ",
        "another device saves just before the write": "saved, then saved | holds first other-device second | 1 sent | ",
        "nothing unusual": "saved, then saved | holds first second | 1 sent | ",
        "the device is forgotten while the log is read": "not-submitted, then unknown | holds first | 0 sent | The Google account or the copy on this device changed meanwhile, so nothing was sent.",
        "the tab is deleted before the read-back": "unknown, then unknown | holds nothing | 1 sent | The save could not be checked yet. Keep this page open and check again before you save anything else.",
        "the tab is renamed before the read-back": "saved, then saved | holds first second | 1 sent | ",
        "the tab is swapped for a copy before the read-back": "saved, then saved | holds first second | 1 sent | ",
        "the tab was deleted before": "not-submitted, then unknown | holds nothing | 0 sent | The checkpoints in your sheet failed their checks, or their tab is missing. Nothing was changed. The copy on this device is kept.",
        "the tab was renamed before": "saved, then saved | holds first second | 1 sent | ",
        "the tab was swapped for a copy before": "saved, then saved | holds first second | 1 sent | ",
        "the write never arrives": "unknown, then unknown | holds first | 1 sent | That checkpoint is not in your sheet yet. Check again, and do not save it a second time.",
        "the write's answer is lost": "saved, then saved | holds first second | 1 sent | ",
        "the write's answer is lost and the tab is renamed": "saved, then saved | holds first second | 1 sent | ",
      }
    `);
  });
});
