// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { ImportReview, RecordResult } from "../../../../../applications/import/import-model";
import { buildManualSheet } from "../../../../../adapters/fideuram/fideuram-manual-sheet";
import {
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  oneMonth,
  reviewedFile,
} from "../../../../../../tests/fixtures/saves/outcomes";
import {
  chooseFile,
  field,
  offers,
  press,
  settle,
  type,
  saveNothingMoved,
} from "../../../../../../tests/fixtures/saves/screen";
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
/** The title bar's arrow, which the view lends its way back to. */
let goBack = (): void => {
  throw new Error("No way back");
};
const lendBack = (back: (() => void) | null): void => {
  if (back !== null) goBack = back;
};
function show(result: () => RecordResult | Promise<RecordResult>, review: () => Promise<ImportReview>, hidden = false) {
  const { save, asked } = answeringSave(result);
  const beginnings: boolean[] = [];
  render(
    <PrivacyProvider hidden={hidden}>
      <ImportView
        prepare={review}
        buildSheet={buildManualSheet}
        ledger={LEDGER}
        createRevision={() => "synthetic-preview"}
        onBack={lendBack}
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

const choose = (): Promise<void> => chooseFile(host, "#statement-file", "synthetic", "synthetic.xlsx");

/** Out of reach at once, and out of sight once its room is gone. */
async function gone(selector: string): Promise<void> {
  expect(host.querySelector(selector)?.closest("[inert]")).not.toBeNull();
  await expect.poll(() => seen(selector)).toBe(false);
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
    unknown: ["completed", "completed", "completed", "now"],
    "saved-not-reloaded": ["completed", "completed", "completed", "now"],
    "not-saved": ["completed", "completed", "now", "later"],
    recorded: ["completed", "completed", "completed", "completed"],
  };
  it.each(Object.keys(AFTER) as (keyof typeof AFTER)[])("says a save is done only when it is: %s", async (status) => {
    show(
      () => RECORD_RESULTS[status],
      () => Promise.resolve(reviewedFile(true)),
    );
    await choose();
    await expect.poll(trail).toEqual(["completed", "now", "later", "later"]);
    await saveNothingMoved(host);
    await expect.poll(trail).toEqual(AFTER[status]);
  });
  it("starts at the statements of the list, and is not shown before a way in is chosen", async () => {
    show(
      () => RECORD_RESULTS.recorded,
      () => Promise.resolve(reviewedFile(true)),
    );
    await settle();
    expect(seen(".journey-steps")).toBe(false);
    await press(host, "Add your history");
    await expect.poll(() => seen(".journey-steps")).toBe(true);
    expect(trail()).toEqual(["now", "later", "later", "later"]);
  });
});

describe("a file with something to review", () => {
  it("stands alone, with one button back to another file", async () => {
    const { beginnings } = show(
      () => RECORD_RESULTS.recorded,
      () => Promise.resolve(reviewedFile(true)),
    );
    await settle();
    expect(beginnings).toEqual([true]);
    expect(seen(".saved-statements")).toBe(true);
    await choose();
    await expect.poll(() => seen("#statement-review, .review")).toBe(true);
    expect(host.querySelector(".import-choice:not(.step-copy *)")).toBeNull();
    await gone(".saved-statements");
    expect(host.querySelector("[aria-controls='earlier-entry-panel']")).toBeNull();
    expect(host.querySelectorAll("#statement-file")).toHaveLength(1);
    expect(host.querySelector(".import-again > label")?.textContent).toBe("Choose Excel files");
    // Told from an effect, which may run after the review is drawn.
    await expect.poll(() => beginnings.at(-1)).toBe(false);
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
          return Promise.resolve(reviewedFile(true));
        }
        return new Promise((done) => {
          answer = done;
        });
      },
    );
    await choose();
    await expect.poll(() => seen(".review")).toBe(true);
    await choose();
    expect(host.querySelector(".import-choice:not(.step-copy *)")).toBeNull();
    expect(field(host, "#statement-file").disabled).toBe(true);
    answer?.(reviewedFile(false));
    await expect.poll(() => host.querySelectorAll(".import-choice")).toHaveLength(2);
  });
  it("leaves both ways in when it has problems", async () => {
    const { beginnings } = show(
      () => RECORD_RESULTS.recorded,
      () => Promise.resolve(reviewedFile(false)),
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
    () => Promise.resolve(reviewedFile(true)),
  );
  await settle();
  const saved = host.querySelector(".saved-statements");
  await press(host, "Enter values");
  await gone(".saved-statements");
  goBack();
  await settle();
  expect(seen(".saved-statements")).toBe(true);
  expect(host.querySelector(".saved-statements")).toBe(saved);
  expect(saved?.closest("[inert]")).toBeNull();
});

it("takes the bank's file over the first typed step, and keeps what was answered there", async () => {
  show(
    () => RECORD_RESULTS.recorded,
    () => Promise.resolve(reviewedFile(true)),
  );
  await press(host, "Enter values");
  await chooseFile(host, "#statement-file-instead", "synthetic", "synthetic.xlsx");
  await expect.poll(() => seen(".review")).toBe(true);
  expect(seen("#manual-entry-panel")).toBe(false);
});

it("sets both typed amounts to nothing on I did not buy or sell this fund, and sends nothing", async () => {
  const { asked } = show(
    () => RECORD_RESULTS.recorded,
    () => Promise.resolve(reviewedFile(true)),
  );
  await choose();
  await expect.poll(() => seen(".review")).toBe(true);
  await press(host, "Yes, I bought or sold");
  await type(host, ".cash-movement-fields .field:first-child input", "10");
  await type(host, ".cash-movement-fields .field:last-child input", "20");
  await press(host, "I did not buy or sell this fund");
  expect(
    [...host.querySelectorAll<HTMLInputElement>(".cash-movement-fields input")].map((input) => input.value),
  ).toEqual(["0", "0"]);
  expect(asked.writes).toEqual([]);
  expect(offers(host)).toContain("Continue");
});

describe("from one step to the next", () => {
  const open = (hidden = false): unknown =>
    show(
      () => RECORD_RESULTS.recorded,
      () => Promise.resolve(reviewedFile(true)),
      hidden,
    );
  const copies = (): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(".step-copy")];
  const shift = (element: Element | null | undefined): number =>
    element ? Number.parseFloat(getComputedStyle(element).translate) || 0 : NaN;
  /** Holds every movement at one share of its time. */
  const hold = (share: number): void => {
    for (const animation of document.getAnimations()) {
      animation.pause();
      animation.currentTime = share * Number(animation.effect?.getComputedTiming().duration ?? 0);
    }
  };
  const go = async (label: string): Promise<void> => {
    [...host.querySelectorAll<HTMLButtonElement>("button:not(.step-copy *)")]
      .find((button) => button.textContent.includes(label) && button.getClientRects().length > 0)
      ?.click();
    await Promise.resolve();
  };

  it("the old one leaves as a picture nobody can press or read, on the side the new one does not come from", async () => {
    open();
    await settle();
    await go("Enter values");
    hold(0);
    const manual = host.querySelector("#manual-entry-panel");
    expect(shift(manual)).toBeGreaterThan(0);
    // The ways in, and the row to earlier history below them.
    expect(copies()).toHaveLength(2);
    for (const old of copies()) {
      expect(old.inert).toBe(true);
      expect(old.ariaHidden).toBe("true");
      expect(old.textContent.trim()).toBe("");
      expect(old.querySelector("[id], [name]")).toBeNull();
    }
    hold(0.4);
    for (const old of copies()) expect(shift(old)).toBeLessThan(0);
    goBack();
    await Promise.resolve();
    // Held at once: a slow machine would otherwise be past the movement before it is looked at.
    hold(0);
    await settle();
    // Turned round midway, the ways in go on from where they are drawn.
    expect(shift(host.querySelector("#file-entry-panel"))).toBeLessThan(0);
    for (const animation of document.getAnimations()) animation.finish();
    await expect.poll(copies).toHaveLength(0);
  });

  it("keeps what was typed, and shows it in the picture that leaves", async () => {
    open();
    await go("Enter values");
    await type(host, ".value-row input", "1234");
    goBack();
    await Promise.resolve();
    // A slow machine would otherwise be past the movement, and the picture gone, before it is looked at.
    hold(0);
    await settle();
    const typed = (part: ParentNode | undefined): string | undefined =>
      part?.querySelector<HTMLInputElement>(".value-row input")?.value;
    expect(typed(copies().find((copy) => copy.id === "" && copy.querySelector(".value-row") !== null))).toBe("1234");
    await go("Go on typing");
    expect(typed(host.querySelector("#manual-entry-panel") ?? undefined)).toBe("1234");
  });

  it("is over at once when the amounts are hidden", async () => {
    open();
    await go("Enter values");
    expect(copies()).not.toHaveLength(0);
    open(true);
    expect(copies()).toHaveLength(0);
  });
});
