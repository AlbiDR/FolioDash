// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { ImportReview, RecordResult, ReviewStatement } from "../../../../../applications/import/import-model";
import { buildManualSheet } from "../../../../../adapters/fideuram/fideuram-manual-sheet";
import { date } from "../../../../../../tests/fixtures/ledger-builders";
import {
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  oneMonth,
  statementOf,
} from "../../../../../../tests/fixtures/saves/outcomes";
import { field, offers, press, settle, type } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import "../../../app/styles/forms-and-buttons.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { ImportView } from "../import-view";

// Where a person is while adding a statement: the trail says the step, and a file with something to review stands alone.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const LEDGER = oneMonth();
const statement: ReviewStatement = { ...statementOf(1100), total: null, categories: [], adjustments: [] };
const reviewed = (ok: boolean): ImportReview => ({
  status: "reviewed",
  dateCandidate: { date: date("2026-02-28"), source: "file-name" },
  sheets: [
    {
      name: "Synthetic sheet",
      raw: { rows: [], date1904: false },
      outcome: ok
        ? { ok: true, statement }
        : { ok: false, issues: [{ code: "synthetic", cell: null, message: "Synthetic problem." }] },
    },
  ],
});

function show(result: () => RecordResult | Promise<RecordResult>, review: () => Promise<ImportReview>) {
  const { save, asked } = answeringSave(result);
  const beginnings: boolean[] = [];
  render(
    <PrivacyProvider hidden={false}>
      <ImportView
        prepare={review}
        buildSheet={buildManualSheet}
        ledger={LEDGER}
        createRevision={() => "synthetic-preview"}
        onRecord={() => undefined}
        save={{ ...save, cadence: "valuation-date" }}
        workbookId={WORKBOOK}
        onBeginning={(beginning) => {
          beginnings.push(beginning);
        }}
      />
    </PrivacyProvider>,
    host,
  );
  return { asked, beginnings };
}

async function choose(): Promise<void> {
  const files = new DataTransfer();
  files.items.add(new File(["synthetic"], "synthetic.xlsx"));
  const input = field(host, "#statement-file");
  input.files = files.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await settle();
}

const seen = (selector: string): boolean => (host.querySelector(selector)?.getClientRects().length ?? 0) > 0;
const trail = (): string[] =>
  [...host.querySelectorAll(".journey-steps li")].map((step) =>
    step.getAttribute("aria-current") === "step"
      ? "now"
      : step.textContent.includes(", completed")
        ? "completed"
        : "later",
  );

describe("the step trail", () => {
  const AFTER: Readonly<Record<"unknown" | "saved-not-reloaded" | "not-saved" | "recorded", string[]>> = {
    unknown: ["completed", "completed", "now"],
    "saved-not-reloaded": ["completed", "completed", "now"],
    "not-saved": ["completed", "now", "later"],
    recorded: ["completed", "completed", "completed"],
  };
  it.each(Object.keys(AFTER) as (keyof typeof AFTER)[])("says a save is done only when it is: %s", async (status) => {
    show(
      () => RECORD_RESULTS[status],
      () => Promise.resolve(reviewed(true)),
    );
    await choose();
    await expect.poll(trail).toEqual(["completed", "now", "later"]);
    await press(host, "No money moved, save");
    await expect.poll(trail).toEqual(AFTER[status]);
  });
  it("starts at the values of an earlier month, and is not shown before a way in is chosen", async () => {
    show(
      () => RECORD_RESULTS.recorded,
      () => Promise.resolve(reviewed(true)),
    );
    await settle();
    expect(seen(".journey-steps")).toBe(false);
    host.querySelector<HTMLElement>("[aria-controls='earlier-entry-panel']")?.click();
    await settle();
    expect(seen(".journey-steps")).toBe(true);
    expect(trail()).toEqual(["now", "later", "later"]);
  });
});

describe("a file with something to review", () => {
  it("stands alone, with one button back to another file", async () => {
    const { beginnings } = show(
      () => RECORD_RESULTS.recorded,
      () => Promise.resolve(reviewed(true)),
    );
    await settle();
    expect(beginnings).toEqual([true]);
    expect(seen(".saved-statements")).toBe(true);
    await choose();
    await expect.poll(() => seen("#statement-review, .review")).toBe(true);
    expect(host.querySelector(".import-choice")).toBeNull();
    expect(seen(".saved-statements")).toBe(false);
    expect(host.querySelector("[aria-controls='earlier-entry-panel']")).toBeNull();
    expect(host.querySelectorAll("#statement-file")).toHaveLength(1);
    expect(host.querySelector(".import-again > label")?.textContent).toBe("Choose Excel files");
    expect(beginnings.at(-1)).toBe(false);
    expect(document.activeElement).not.toBe(document.body);
  });
  it("stays alone while the next file is read", async () => {
    let answer: ((review: ImportReview) => void) | undefined;
    let first = true;
    show(
      () => RECORD_RESULTS.recorded,
      () => {
        if (first) {
          first = false;
          return Promise.resolve(reviewed(true));
        }
        return new Promise((done) => {
          answer = done;
        });
      },
    );
    await choose();
    await expect.poll(() => seen(".review")).toBe(true);
    await choose();
    expect(host.querySelector(".import-choice")).toBeNull();
    expect(field(host, "#statement-file").disabled).toBe(true);
    answer?.(reviewed(false));
    await expect.poll(() => host.querySelectorAll(".import-choice")).toHaveLength(2);
  });
  it("leaves both ways in when it has problems", async () => {
    const { beginnings } = show(
      () => RECORD_RESULTS.recorded,
      () => Promise.resolve(reviewed(false)),
    );
    await choose();
    await expect.poll(() => host.textContent).toContain("Synthetic problem.");
    expect(host.querySelectorAll(".import-choice")).toHaveLength(2);
    expect(host.querySelectorAll("#statement-file")).toHaveLength(1);
    expect(beginnings).not.toContain(false);
  });
});

it("hides the saved statements while values are typed, and brings the same ones back", async () => {
  show(
    () => RECORD_RESULTS.recorded,
    () => Promise.resolve(reviewed(true)),
  );
  await settle();
  const saved = host.querySelector(".saved-statements");
  await press(host, "Enter values");
  expect(seen(".saved-statements")).toBe(false);
  await press(host, "Use an Excel file instead");
  expect(seen(".saved-statements")).toBe(true);
  expect(host.querySelector(".saved-statements")).toBe(saved);
});

it("sets both typed amounts to nothing on No money moved for this fund, and sends nothing", async () => {
  const { asked } = show(
    () => RECORD_RESULTS.recorded,
    () => Promise.resolve(reviewed(true)),
  );
  await choose();
  await expect.poll(() => seen(".review")).toBe(true);
  await press(host, "Yes, money went in or out");
  await type(host, ".cash-movement-fields .field:first-child input", "10");
  await type(host, ".cash-movement-fields .field:last-child input", "20");
  await press(host, "No money moved for this fund");
  expect(
    [...host.querySelectorAll<HTMLInputElement>(".cash-movement-fields input")].map((input) => input.value),
  ).toEqual(["0", "0"]);
  expect(asked.writes).toEqual([]);
  expect(offers(host)).toContain("Confirm and record");
});
