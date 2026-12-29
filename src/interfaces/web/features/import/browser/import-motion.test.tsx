// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";
import { buildManualSheet } from "../../../../../adapters/fideuram/fideuram-manual-sheet";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { EMPTY_LEDGER } from "../../../../../core/portfolio/ledger";
import { applyImport } from "../../../../../core/statements/import-plan";
import { command, date, euros, fundStatement, syntheticIsin } from "../../../../../../tests/fixtures/ledger-builders";
import { RECORD_RESULTS, WORKBOOK, answeringSave, reviewedFile } from "../../../../../../tests/fixtures/saves/outcomes";
import { answerTo, chooseFile, choose as ticked, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/forms-and-buttons.css";
import "../../../shared/ui/motion/layers.css";
import "../../../shared/ui/motion/screens.css";
import "../../../shared/ui/motion/state-controls.css";
import { overviewFromLedger } from "../../../app/session/overview-from-ledger";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { ImportView } from "../import-view";
import { StandAside } from "../steps/stand-aside";

// Whatever a press changes on the import page starts from what is drawn: with every movement held at its start, the page
// is as high as it was before the press. A part that came or went in one frame would show here as a jump.
const host = document.createElement("div");
// Holds the margins of the page, which give back the gap of a part that leaves.
host.style.display = "flow-root";
document.body.append(host);
beforeEach(async () => {
  await page.viewport(414, 896);
  open();
});
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const [FIRST, SECOND] = [syntheticIsin("FUNDA"), syntheticIsin("FUNDB")];
const MONTHS = ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30", "2026-05-31", "2026-06-30", "2026-07-31"];

function manyMonths(): LedgerState {
  let ledger = EMPTY_LEDGER;
  for (const day of MONTHS) {
    const funds = [FIRST, SECOND].map((isin) =>
      ledger === EMPTY_LEDGER ? command(isin, "Start", { openingNetInvested: euros(900) }) : command(isin, "Keep"),
    );
    const next = applyImport(
      ledger,
      fundStatement([
        [FIRST, 1000],
        [SECOND, 2000],
      ]),
      date(day),
      funds,
      `synthetic-${day}`,
    );
    if (!next.ok) throw new Error("The synthetic month was refused.");
    ledger = next.state;
  }
  return ledger;
}
const LEDGER = manyMonths();
/** The title bar's arrow, which the view lends its way back to. */
let goBack = (): void => {
  throw new Error("No way back");
};
const lendBack = (back: (() => void) | null): void => {
  if (back !== null) goBack = back;
};
const MONTH = reviewedFile(
  true,
  fundStatement([
    [FIRST, 1100],
    [SECOND, 2000],
  ]),
  "2026-08-31",
);

function open(): void {
  const { save } = answeringSave(() => RECORD_RESULTS.recorded);
  const refuse = () => Promise.resolve(RECORD_RESULTS["not-saved"]);
  render(
    <PrivacyProvider hidden={false}>
      <ImportView
        prepare={() => Promise.resolve(MONTH)}
        buildSheet={buildManualSheet}
        ledger={LEDGER}
        createRevision={() => "synthetic-preview"}
        onBack={lendBack}
        onRecord={() => undefined}
        save={{ ...save, cadence: "valuation-date", revise: refuse }}
        workbookId={WORKBOOK}
        overviewOf={(ledger) => overviewFromLedger(ledger, "recorded", undefined)}
      />
    </PrivacyProvider>,
    host,
  );
}

const find = (selector: string): HTMLElement => {
  const found = [...host.querySelectorAll<HTMLElement>(selector)].find((part) => part.closest(".step-copy") === null);
  if (found === undefined) throw new Error(`No ${selector}`);
  return found;
};
const height = (): number => host.getBoundingClientRect().height;

/** Lets what a press changed be drawn, and the effects that follow it, with no frame in between. */
async function rendered(): Promise<void> {
  for (let turn = 0; turn < 8; turn++) await Promise.resolve();
}
/** One that ended before stays at its end, where it holds a part in place. */
function holdAtStart(): void {
  for (const animation of document.getAnimations()) {
    if (animation.playState === "finished") continue;
    animation.pause();
    animation.currentTime = 0;
  }
}
/** Every way on the page over, and nothing left on its way out. */
async function rested(): Promise<void> {
  await expect
    .poll(() => {
      for (const animation of document.getAnimations()) animation.finish();
      return host.querySelectorAll(
        "[data-stepping], .step-copy, [data-present='false']:not([hidden]), :is(li, .manual-fund, .value-row)[inert]",
      ).length;
    })
    .toBe(0);
  await settle();
}
function pressed(label: string): void {
  const button = [...host.querySelectorAll<HTMLElement>("button, label")].find(
    (part) =>
      part.closest(".step-copy, [inert]") === null &&
      part.getClientRects().length > 0 &&
      (part.ariaLabel ?? part.textContent).trim().startsWith(label),
  );
  if (button === undefined) throw new Error(`No "${label}"`);
  button.click();
}
function typed(selector: string, text: string): void {
  const input = find(selector);
  if (!(input instanceof HTMLInputElement)) throw new Error(`No field ${selector}`);
  input.value = text;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

/** The page after `change`, first at the start of its way, where nothing may have jumped, then at rest. */
async function glides(change: () => void, within = 2): Promise<void> {
  await rested();
  const before = height();
  change();
  await rendered();
  holdAtStart();
  expect(Math.abs(height() - before)).toBeLessThan(within);
  await rested();
  // It did change, or the start would prove nothing.
  expect(Math.abs(height() - before)).toBeGreaterThan(10);
}
const go = async (label: string): Promise<void> => {
  pressed(label);
  await rendered();
  await rested();
};

it("the saved statements leave for the values, and come back", async () => {
  await glides(() => {
    pressed("Enter values");
  });
  expect(find(".saved-statements").getClientRects()).toHaveLength(0);
  await glides(() => {
    goBack();
  });
});

it("a correction closes with what it said", async () => {
  await go("Edit");
  find(".fix-pick").click();
  await expect.poll(() => host.querySelector("#fix-new-file")).not.toBeNull();
  const chosen = new DataTransfer();
  chosen.items.add(new File(["synthetic"], "synthetic.xlsx"));
  const input = find("#fix-new-file") as HTMLInputElement;
  input.files = chosen.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await expect.poll(() => host.querySelector("#fix-check-file")).not.toBeNull();
  // The panel leaves on its own clock, and the correction opens behind it.
  find("#fix-check-file").click();
  await expect
    .poll(() => {
      for (const animation of document.getAnimations()) animation.finish();
      return host.querySelector(".import-replacing");
    })
    .not.toBeNull();
  await rested();
  await glides(() => {
    pressed("Keep it as it is");
  });
});

it("the list takes the place of the ways in, and the form for a month that of the list", async () => {
  await glides(() => {
    pressed("Add several or older statements");
  });
  await glides(() => {
    pressed("Type a month");
  });
  await glides(() => {
    pressed("Back to the list");
  });
  await glides(() => {
    pressed("Back to adding one statement");
  });
});

it("older statements come and go under the newest", async () => {
  await glides(() => {
    pressed("Show all 7");
  });
  expect(host.querySelectorAll(".saved-statements-list li")).toHaveLength(7);
  await glides(() => {
    pressed("Show the newest only");
  });
  expect(host.querySelectorAll(".saved-statements-list li")).toHaveLength(6);
});

/** Typing the values, with money moved in the funds that are named. */
async function toValues(...moved: readonly string[]): Promise<void> {
  await go("Enter values");
  await answerTo(host, "Did you buy or sell any funds", moved.length === 0 ? "No" : "Yes");
  for (const fund of moved) await ticked(host, fund);
  await go("Continue");
}
async function toQuestions(): Promise<void> {
  await chooseFile(host, "#statement-file", "synthetic", "synthetic.xlsx");
  await expect.poll(() => host.querySelector(".review")).not.toBeNull();
  await rested();
}

it("the calendar opens under the day in its own time, and closes again", async () => {
  await go("Enter values");
  await page.viewport(414, 2000);
  await glides(() => {
    pressed("Other");
  });
  await glides(() => {
    pressed("Today");
  });
});

it("a step takes the place of the one before it, and gives it back", async () => {
  await go("Enter values");
  await go("No");
  await glides(() => {
    pressed("Continue");
  });
  await glides(() => {
    pressed("Check before saving");
  });
  await glides(() => {
    pressed("No, go back");
  });
});

it("a fund added, taken away or brought back moves the page from where it is", async () => {
  await page.viewport(414, 2000);
  await toValues("A fund I did not have before");
  await glides(() => {
    pressed("Add another fund");
  });
  await glides(() => {
    pressed("Remove new fund 2");
  });
  expect(host.querySelectorAll(".manual-fund")).toHaveLength(1);
});

it("a new fund that was taken away does not stop the form from going on while it fades", async () => {
  await toValues("A fund I did not have before");
  pressed("Remove new fund");
  await rendered();
  holdAtStart();
  expect(host.querySelector("[inert] .manual-fund, .manual-fund[inert]")).not.toBeNull();
  // It was the only fund money had moved in, so the first question is open again.
  pressed("Check before saving");
  await rested();
  expect(find(".manual-step:not([hidden]) h3").textContent).toContain("Did you buy or sell any funds");
});

it("a fund that is taken away fades at its place, out of reach, while the next one goes there", async () => {
  await page.viewport(414, 2000);
  await toValues("A fund I did not have before");
  await go("Add another fund");
  const [first, second] = [...host.querySelectorAll<HTMLElement>(".manual-fund")];
  if (first === undefined || second === undefined) throw new Error("No two new funds");
  // Against the page: the window may go to the field that is typed in next.
  const top = (part: HTMLElement): number => part.getBoundingClientRect().top - host.getBoundingClientRect().top;
  const [at, next] = [top(first), top(second)];
  pressed("Remove new fund 1");
  await rendered();
  holdAtStart();
  expect(first.isConnected).toBe(true);
  expect(first.inert).toBe(true);
  expect(Math.abs(top(first) - at)).toBeLessThan(1);
  expect(Math.abs(top(second) - next)).toBeLessThan(1);
  await rested();
  await expect.poll(() => first.isConnected).toBe(false);
  await expect.poll(() => Math.abs(top(second) - at)).toBeLessThan(1);
});

it("what happened to a fund brings its boxes, and takes them away, from where its card is", async () => {
  await toValues("Fund FUNDA");
  await glides(() => {
    pressed("Bought");
  });
  await glides(() => {
    pressed("Other");
  });
  await glides(() => {
    pressed("Got cash");
  });
  await glides(() => {
    pressed("Sold all");
  });
});

it("a fund that is gone leaves the short list for a card of its own", async () => {
  await toValues();
  await glides(() => {
    pressed("Add the shares of Fund FUNDB");
  });
  await glides(() => {
    typed(`#held-${SECOND}-value`, "0");
  });
  await glides(() => {
    pressed("I sold all of Fund FUNDB");
  }, 4);
  expect(host.querySelectorAll(".manual-fund")).toHaveLength(1);
  expect(host.querySelectorAll(".value-row")).toHaveLength(1);
});

it("the money questions open from the short one, and what cannot be recorded comes and goes", async () => {
  await toQuestions();
  // Each fund's card may be off by its own small gap, and the line that says how far it is by its words.
  await glides(() => {
    pressed("Yes, money went in or out");
  }, 13);
  await glides(() => {
    typed(".cash-movement-fields input", "abc");
  });
  await glides(() => {
    typed(".cash-movement-fields input", "10");
    // The other fund has no amount yet, which is a question and never taken as zero.
    typed(".fund-question + .fund-question .cash-movement-fields input", "0");
  });
});

it("leaves nothing on the page around it when a part that stands aside goes midway", async () => {
  // The page around it is a grid that outlives it, as the app's own page does.
  const grid = document.createElement("div");
  grid.style.display = "grid";
  grid.style.rowGap = "16px";
  host.append(grid);
  const part = (aside: boolean): void => {
    render(<StandAside aside={aside}>History</StandAside>, grid);
  };
  part(false);
  await rendered();
  part(true);
  await rendered();
  expect(grid.getAnimations()).not.toHaveLength(0);
  render(null, grid);
  expect(grid.getAnimations()).toHaveLength(0);
});

it("a fund that was removed last does not come back with the next one", async () => {
  await go("Add several or older statements");
  await go("Type a month");
  const held = host.querySelectorAll(".manual-fund").length;
  await go("Add another fund");
  await go("Remove this fund");
  expect(host.querySelectorAll(".manual-fund")).toHaveLength(held);
  pressed("Add another fund");
  await rendered();
  expect(host.querySelectorAll(".manual-fund")).toHaveLength(held + 1);
});
