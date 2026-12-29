// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import type { ImportPreparer, RemoteSave } from "../../../../../../applications/import/import-model";
import type { TakenBackStatement } from "../../../../../../applications/session/session-model";
import { buildManualSheet } from "../../../../../../adapters/fideuram/fideuram-manual-sheet";
import { date } from "../../../../../../../tests/fixtures/ledger-builders";
import { between, everyFrame } from "../../../../../../../tests/fixtures/saves/frames";
import {
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  oneMonth,
  reviewedFile,
  statementOf,
} from "../../../../../../../tests/fixtures/saves/outcomes";
import "../../../../shared/tokens.css";
import "../../../../shared/ui/motion/layers.css";
import { overviewFromLedger } from "../../../../app/session/overview-from-ledger";
import { PrivacyProvider } from "../../../../presentation/privacy/privacy";
import { ImportView } from "../../import-view";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const LEDGER = oneMonth();
const { save } = answeringSave(() => RECORD_RESULTS.recorded);
const port: RemoteSave = {
  ...save,
  cadence: "valuation-date",
  revise: () => Promise.resolve(RECORD_RESULTS.recorded),
};
const HANDED: Parameters<typeof ImportView>[0]["handed"] = {
  of: date("2026-01-31"),
  files: [new File(["synthetic"], "synthetic.xlsx")],
};

function show(prepare: ImportPreparer, handed?: typeof HANDED, takenBack: TakenBackStatement | null = null): void {
  render(
    <PrivacyProvider hidden={false}>
      <ImportView
        prepare={prepare}
        handed={handed}
        buildSheet={buildManualSheet}
        ledger={LEDGER}
        createRevision={() => "synthetic-preview"}
        onRecord={() => undefined}
        save={port}
        workbookId={WORKBOOK}
        takenBack={takenBack}
        overviewOf={(ledger) => overviewFromLedger(ledger, "recorded", undefined)}
      />
    </PrivacyProvider>,
    host,
  );
}

it("keeps the saved values in sight while a first file is read, and lets them go over a moment", async () => {
  let read: () => void = () => undefined;
  const file = reviewedFile(true, statementOf(1100), "2026-01-31");
  show(
    () =>
      new Promise((done) => {
        read = () => {
          done(file);
        };
      }),
    HANDED,
  );
  await expect.poll(() => host.querySelector(".import-replacing")).not.toBeNull();
  await new Promise((done) => setTimeout(done, 700));
  const notice = host.querySelector(".import-replacing") as HTMLElement;
  expect(notice.textContent).toContain("Add the right one below.");
  expect(notice.querySelector("details")).toBeNull();
  const heights = await everyFrame(
    1500,
    () => notice.getBoundingClientRect().height,
    () => {
      read();
    },
  );
  expect(notice.textContent).toContain("Check the new one below.");
  expect(notice.querySelector("details")).not.toBeNull();
  expect(between(heights)).toBeGreaterThan(0);
});

it("brings the way to put a statement back over a moment", async () => {
  const none: ImportPreparer = () => Promise.resolve({ status: "unreadable-file", message: "Synthetic." });
  show(none);
  await new Promise((done) => setTimeout(done, 700));
  const card = host.querySelector(".saved-statements") as HTMLElement;
  const heights = await everyFrame(
    900,
    () => card.getBoundingClientRect().height,
    () => {
      show(none, undefined, { date: date("2026-02-28"), replaced: false });
    },
  );
  expect(card.textContent).toContain("Put it back");
  expect(between(heights)).toBeGreaterThan(0);
});
