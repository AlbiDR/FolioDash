import { describe, expect, it } from "vitest";
import type { FakeGoogle } from "../../../../tests/fixtures/fake-google";
import {
  appendRaw,
  command,
  required,
  setup,
} from "../../../../tests/fixtures/google-adapters/direct-expenses-support";
import { EXPENSE_LOG_TITLE, saveExpense } from "../direct-expenses";
import type { RestClient } from "../rest";
import { EXPENSE_METADATA_KEY, EXPENSE_RECORD_ROLE } from "../sheets-layout";
import { type AppendLog, type LogRows, readLog } from "./append-log";

// Synthetic data only.
const LOG: AppendLog = {
  key: EXPENSE_METADATA_KEY,
  role: EXPENSE_RECORD_ROLE,
  title: EXPENSE_LOG_TITLE,
  unreachable: "unreachable",
  unreadable: "unreadable",
};

/** A workbook whose log holds one command. */
async function logged(): Promise<{ google: FakeGoogle; id: string }> {
  const place = await setup();
  await saveExpense(place.google.client, place.google.token, place.id, command("first"));
  return place;
}
const isRows = (url: string): boolean => url.includes("/values/");
const ids = (read: LogRows): unknown =>
  read.status === "ok" ? read.payloads.map((payload) => (payload as { readonly id: string }).id) : read.status;

/** Moves the marked records tab to another name, and puts a tab nobody marked under the usual one. */
function moveAside(google: FakeGoogle, id: string, rows: (records: unknown[][]) => unknown[][]): () => void {
  const tabs = required(google.workbooks.get(id));
  const records = required(tabs.get(LOG.title));
  tabs.set("Moved by hand", records);
  tabs.set(LOG.title, { ...records, id: 9_999, developerMetadata: [], rows: rows(records.rows) });
  return () => {
    tabs.delete("Moved by hand");
    tabs.set(LOG.title, records);
  };
}

describe("reading a log that is known to exist", () => {
  it("asks for the description and the rows together, and for nothing twice", async () => {
    const { google, id } = await logged();
    const asked: string[] = [];
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const reading = readLog(
      async (call) => {
        asked.push(isRows(call.url) ? "rows" : "description");
        await gate;
        return google.client(call);
      },
      google.token,
      id,
      LOG,
      true,
    );
    await Promise.resolve();
    expect(asked).toEqual(["description", "rows"]);
    release();
    expect(ids(await reading)).toEqual(["first"]);
    expect(asked).toHaveLength(2);
  });

  it("asks for the description alone while the log is not known to exist", async () => {
    const { google, id } = await setup();
    const before = google.calls.length;
    expect(await readLog(google.client, google.token, id, LOG)).toEqual({ status: "absent" });
    expect(google.calls.slice(before)).toHaveLength(1);
  });

  it("gives the same answer as reading in turn, whatever state the workbook is in", async () => {
    const states: Readonly<Record<string, (google: FakeGoogle, id: string) => void>> = {
      healthy: () => undefined,
      "two commands": (google, id) => {
        appendRaw(google, id, command("second", "2026-11-05"));
      },
      "renamed tab": (google, id) => {
        const tabs = required(google.workbooks.get(id));
        tabs.set("Moved by hand", required(tabs.get(LOG.title)));
        tabs.delete(LOG.title);
      },
      "an unmarked copy under the usual name": (google, id) => {
        moveAside(google, id, (rows) => rows.slice(0, 1));
      },
      "deleted tab": (google, id) => {
        required(google.workbooks.get(id)).delete(LOG.title);
      },
      "marker removed": (google, id) => {
        required(google.tab(id, LOG.title)).developerMetadata = [];
      },
      "marker of an unknown kind": (google, id) => {
        const [marker] = required(google.tab(id, LOG.title)).developerMetadata;
        required(google.tab(id, LOG.title)).developerMetadata.push({ ...marker, metadataValue: "unknown-v9" });
      },
      "marker on two tabs": (google, id) => {
        const records = required(google.tab(id, LOG.title));
        const [marker] = records.developerMetadata;
        required(google.workbooks.get(id)).set("Second", {
          ...records,
          id: 9_999,
          developerMetadata: [{ ...marker, location: { sheetId: 9_999 } }],
        });
      },
      "damaged row": (google, id) => {
        required(required(google.tab(id, LOG.title)).rows[1])[2] = "wrong";
      },
      "damaged header": (google, id) => {
        required(google.tab(id, LOG.title)).rows[0] = ["schema", "payload"];
      },
      "emptied tab": (google, id) => {
        required(google.tab(id, LOG.title)).rows = [];
      },
      "missing workbook": (google, id) => {
        google.deleteWorkbook(id);
      },
      "expired access": (google) => {
        google.token = "a-newer-token";
      },
    };
    const together: Record<string, LogRows> = {};
    const inTurn: Record<string, LogRows> = {};
    for (const [name, change] of Object.entries(states)) {
      const { google, id } = await logged();
      const { token } = google;
      change(google, id);
      together[name] = await readLog(google.client, token, id, LOG, true);
      inTurn[name] = await readLog(google.client, token, id, LOG);
    }
    expect(together).toEqual(inTurn);
    expect(ids(required(together["an unmarked copy under the usual name"]))).toEqual(["first"]);
  });
});

/** Answers the two requests in a chosen order, with something happening to the workbook between them. */
function between(google: FakeGoogle, first: "rows" | "description", happens: () => void): RestClient {
  let done: () => void = () => undefined;
  const turn = new Promise<void>((resolve) => {
    done = resolve;
  });
  let served = false;
  return async (call) => {
    if ((first === "rows") !== isRows(call.url)) await turn;
    const answer = await google.client(call);
    if (!served) {
      served = true;
      happens();
      done();
    }
    return answer;
  };
}

describe("the early rows of a log count only when the description bears them out", () => {
  it("drops rows of a tab that only held the usual name for a moment", async () => {
    const { google, id } = await logged();
    const putBack = moveAside(google, id, () => [["personal", "note"]]);
    expect(ids(await readLog(between(google, "rows", putBack), google.token, id, LOG, true))).toEqual(["first"]);
  });

  it("reads the marked tab when it is renamed between the two answers", async () => {
    const { google, id } = await logged();
    const rest = between(google, "rows", () => {
      moveAside(google, id, (rows) => rows.slice(0, 1));
    });
    expect(ids(await readLog(rest, google.token, id, LOG, true))).toEqual(["first"]);
  });

  it("reports a tab deleted between the two answers as damaged, never as its early rows", async () => {
    const { google, id } = await logged();
    const rest = between(google, "rows", () => {
      required(google.workbooks.get(id)).delete(LOG.title);
    });
    expect(await readLog(rest, google.token, id, LOG, true)).toEqual({ status: "damaged" });
  });

  it("sees a command another device adds after the description was answered", async () => {
    const { google, id } = await logged();
    const rest = between(google, "description", () => {
      appendRaw(google, id, command("second", "2026-11-05"));
    });
    expect(ids(await readLog(rest, google.token, id, LOG, true))).toEqual(["first", "second"]);
  });

  it("reads again after an early read that failed, and reports a failure only from that later read", async () => {
    const { google, id } = await logged();
    google.faults.push({ match: /^GET .*\/values\//u, status: 503 });
    expect(ids(await readLog(google.client, google.token, id, LOG, true))).toEqual(["first"]);
    google.faults.push({ match: /^GET .*\/values\//u, network: true }, { match: /^GET .*\/values\//u, network: true });
    expect(await readLog(google.client, google.token, id, LOG, true)).toEqual({
      status: "unavailable",
      message: "unreadable",
    });
  });

  it("answers with the description's failure at once, and a later failure of the rows harms nothing", async () => {
    const { google, id } = await logged();
    let failRows: (reason: Error) => void = () => undefined;
    const rest: RestClient = (call) =>
      isRows(call.url)
        ? new Promise((_resolve, reject) => {
            failRows = reject;
          })
        : Promise.resolve({ status: 503, json: () => Promise.resolve({}) });
    expect(await readLog(rest, google.token, id, LOG, true)).toEqual({
      status: "unavailable",
      message: "unreachable",
    });
    // Vitest fails the run on a rejection nobody handles, so the lost rows only have to be let through.
    failRows(new Error("Synthetic connection lost"));
    for (let step = 0; step < 20; step++) await Promise.resolve();
  });
});
