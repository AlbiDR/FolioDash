// First, as in the app: it changes how events and fields behave.
import "preact/compat";
import { type JSX, render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { server, userEvent } from "vitest/browser";
import type { CheckResult, RecordResult } from "../../../../applications/import/import-model";
import { toEuroCents } from "../../../../core/values/money";
import { CHECK_RESULTS, RECORD_RESULTS, statusesOf } from "../../../../../tests/fixtures/saves/outcomes";
import { notices, offers, settle } from "../../../../../tests/fixtures/saves/screen";
import "../../shared/tokens.css";
import "../../shared/ui/motion/layers.css";
import { Amount, PrivacyProvider } from "../privacy/privacy";
import { SaveOutcome, type SaveToExplain } from "../save-outcome";

const host = document.createElement("div");
document.body.append(host);
const onCheck = vi.fn<() => void>();
const onRetry = vi.fn<() => void>();
afterEach(() => {
  render(null, host);
  host.replaceChildren();
  vi.clearAllMocks();
});

const CHECK = "Check what happened";
const RETRY = "Try again";
const WORDS = "Synthetic words.";
const retry = (
  <button type="button" onClick={onRetry}>
    {RETRY}
  </button>
);

type Answer = RecordResult | CheckResult;
type Outcome = SaveToExplain<Answer>;
/** A next step for every settled status, as a careless screen could pass them. */
const NEXT = { "not-saved": retry, stale: retry, rejected: retry, damaged: retry, "not-recorded": retry };
/** The same for every status there is. No screen can write this: the type has no place for it, so it is forced here. */
const SMUGGLED: typeof NEXT = Object.fromEntries(
  statusesOf({ ...RECORD_RESULTS, ...CHECK_RESULTS }).map((status) => [status, retry]),
) as typeof NEXT;

const told = (answer: Answer, more: Partial<Outcome> = {}): Outcome => ({
  answer,
  title: "Synthetic title",
  words: <p>{WORDS}</p>,
  next: NEXT,
  ...more,
});
/** `null` for `check` is a screen with no spreadsheet to ask. */
function show(
  outcome: Outcome | null,
  check: { readonly onCheck: () => void; readonly checking?: boolean } | null = { onCheck },
  hidden = false,
): void {
  render(
    <PrivacyProvider hidden={hidden}>
      <SaveOutcome level={4} outcome={outcome} check={check ?? undefined} />
    </PrivacyProvider>,
    host,
  );
}
const HEAD = ["review-problem (alert)", "h4: Synthetic title", `p: ${WORDS}`];
/** An outcome nobody can answer for yet is a quiet card, never an error. */
const UNSURE = ["notice notice-unknown (alert)", ...HEAD.slice(1)];
/** The notice of a save whose result is not known, up to its button. */
const UNKNOWN = [...UNSURE, "p: Do not try again yet. Checking only reads your spreadsheet and changes nothing."];
/** Not to repeat the save: a save that arrived says so in its own words, until there is no check to press. */
const repeats = (answer: Answer, connected: boolean): string[] =>
  !connected
    ? ["p: Do not try again yet. Connect your spreadsheet first, then look in your history for this."]
    : answer.status === "saved-not-reloaded"
      ? []
      : UNKNOWN.slice(-1);
const wrapper = (): HTMLElement | null => host.querySelector(".presence");
async function gone(): Promise<void> {
  await vi.waitFor(
    () => {
      expect(host.childElementCount).toBe(0);
    },
    { timeout: 5000 },
  );
}

// What each answer may offer, written out by hand so that the rule is not tested against itself.
const OFFERED = {
  record: {
    recorded: null,
    "saved-not-reloaded": CHECK,
    unknown: CHECK,
    "not-saved": RETRY,
    stale: RETRY,
    rejected: RETRY,
    damaged: RETRY,
  } satisfies Record<RecordResult["status"], string | null>,
  check: {
    recorded: null,
    "saved-not-reloaded": CHECK,
    "cannot-tell": CHECK,
    "not-recorded": RETRY,
  } satisfies Record<CheckResult["status"], string | null>,
};
const EVERY: readonly (readonly [string, Answer, string | null])[] = [
  ...statusesOf(OFFERED.record).map(
    (status) => [`a save: ${status}`, RECORD_RESULTS[status], OFFERED.record[status]] as const,
  ),
  ...statusesOf(OFFERED.check).map(
    (status) => [`a check: ${status}`, CHECK_RESULTS[status], OFFERED.check[status]] as const,
  ),
];
const UNCERTAIN = EVERY.filter(([, , offered]) => offered === CHECK);
const SETTLED = EVERY.filter(([, , offered]) => offered === RETRY);

describe("what an answer may offer", () => {
  it.each(EVERY)("%s", (_name, answer, offered) => {
    show(told(answer));
    expect(notices(host)).toEqual(
      offered === null
        ? []
        : [[...(offered === CHECK ? [...UNSURE, ...repeats(answer, true)] : HEAD), `button: ${offered}`]],
    );
    expect(host.childElementCount).toBe(offered === null ? 0 : 1);
  });

  it.each(UNCERTAIN)("a retry forced on an uncertain answer is not drawn, after %s", async (_name, answer) => {
    show(told(answer, { next: SMUGGLED }));
    expect(offers(host)).toEqual([CHECK]);
    expect(host.textContent).not.toContain(RETRY);
    await userEvent.click(host.querySelector("button") as HTMLButtonElement);
    expect(onCheck).toHaveBeenCalledOnce();
    expect(onRetry).not.toHaveBeenCalled();
  });

  it.each(UNCERTAIN)("with no spreadsheet to ask the words stay, without a button, after %s", (_name, answer) => {
    show(told(answer, { next: SMUGGLED }), null);
    expect(notices(host)).toEqual([[...UNSURE, ...repeats(answer, false)]]);
    expect(host.querySelector("button")).toBeNull();
  });

  it.each(SETTLED)("a settled answer never offers the check, after %s", async (_name, answer) => {
    for (const check of [{ onCheck }, { onCheck, checking: true }, null]) {
      show(told(answer), check);
      expect(offers(host)).toEqual([RETRY]);
      expect(host.querySelectorAll("button")).toHaveLength(1);
    }
    await userEvent.click(host.querySelector("button") as HTMLButtonElement);
    expect(onRetry).toHaveBeenCalledOnce();
    expect(onCheck).not.toHaveBeenCalled();
    const { next, ...withoutNext } = told(answer);
    expect(next).toBe(NEXT);
    show(withoutNext);
    expect(notices(host)).toEqual([HEAD]);
  });

  it("an answer nobody has judged counts as uncertain", () => {
    show(told({ status: "queued" } as unknown as Answer, { next: { ...SMUGGLED, queued: retry } as typeof NEXT }));
    expect(offers(host)).toEqual([CHECK]);
  });

  it("nothing is drawn while there is nothing to explain", () => {
    show(null);
    expect(host.childElementCount).toBe(0);
  });

  it("the title takes the level of its screen", () => {
    render(<SaveOutcome level={3} outcome={told(RECORD_RESULTS.unknown)} check={undefined} />, host);
    expect(host.querySelector("h3")?.textContent).toBe("Synthetic title");
  });
});

describe("the types", () => {
  it("have no place for a next step after an uncertain answer, and want one decided for every settled answer", () => {
    const uncertain = (): JSX.Element => (
      <SaveOutcome<RecordResult>
        level={4}
        check={undefined}
        outcome={{
          answer: RECORD_RESULTS.unknown,
          title: "",
          words: "",
          // @ts-expect-error "unknown" cannot be given a next step.
          next: { "not-saved": null, stale: null, rejected: null, damaged: null, unknown: retry },
        }}
      />
    );
    const forgotten = (): JSX.Element => (
      <SaveOutcome<RecordResult>
        level={4}
        check={undefined}
        outcome={{
          answer: RECORD_RESULTS.stale,
          title: "",
          words: "",
          // @ts-expect-error "damaged" was not decided.
          next: { "not-saved": retry, stale: null, rejected: null },
        }}
      />
    );
    // @ts-expect-error a screen must say whether the spreadsheet can be asked.
    const silent = (): JSX.Element => <SaveOutcome level={4} outcome={null} />;
    expect([uncertain, forgotten, silent]).toHaveLength(3);
  });
});

describe("coming, staying and going", () => {
  it.each(UNCERTAIN)("is announced at once, before any motion has finished, after %s", async (_name, answer) => {
    show(null);
    show(told(answer));
    await Promise.resolve();
    const alert = host.querySelector('[data-spoken="urgent"]');
    expect(alert?.textContent).toContain(WORDS);
    expect(alert?.closest("[aria-hidden], [inert], [hidden]")).toBeNull();
    // Spoken through the urgent region in the next frame, while the notice is still arriving.
    await new Promise(requestAnimationFrame);
    expect(document.querySelector('[data-announcer="urgent"]')?.textContent).toContain(WORDS);
    expect(wrapper()?.getAttribute("data-settled")).toBe("false");
  });

  it("keeps the notice while a check runs, and its button says so and cannot be pressed", () => {
    show(told(RECORD_RESULTS.unknown));
    const notice = host.querySelector(".notice-unknown");
    show(told(RECORD_RESULTS.unknown), { onCheck, checking: true });
    expect(host.querySelector(".notice-unknown")).toBe(notice);
    expect(notices(host)).toEqual([[...UNKNOWN, "button: Checking the save… (disabled)"]]);
    expect(host.querySelector("button")?.getAttribute("aria-busy")).toBe("true");
    host.querySelector("button")?.click();
    expect(onCheck).not.toHaveBeenCalled();
  });

  it("trades the check for the next step in one step when the answer settles", () => {
    show(told(RECORD_RESULTS.unknown));
    show(told(CHECK_RESULTS["not-recorded"]));
    expect([...host.querySelectorAll("button")].map((button) => button.textContent)).toEqual([RETRY]);
    show(told(RECORD_RESULTS.unknown));
    expect([...host.querySelectorAll("button")].map((button) => button.textContent)).toEqual([CHECK]);
  });

  it.each([
    ["nothing is left to explain", null],
    ["the save turns out recorded", told(RECORD_RESULTS.recorded, { title: "Wrong", words: <p>Wrong</p> })],
  ] as const)("takes its words along when %s, and can no longer be used", async (_name, next) => {
    show(told(RECORD_RESULTS.unknown));
    show(next);
    await Promise.resolve();
    expect(wrapper()?.inert).toBe(true);
    expect(host.textContent).toContain(WORDS);
    expect(host.textContent).not.toContain("Wrong");
    expect(offers(host)).toEqual([]);
    await gone();
  });

  it("lets the keyboard reach the check and press it", async () => {
    show(told(RECORD_RESULTS.unknown));
    await settle();
    // Safari leaves buttons out of the Tab order unless Option is held.
    await userEvent.keyboard(server.browser === "webkit" ? "{Alt>}{Tab}{/Alt}" : "{Tab}");
    expect(document.activeElement?.textContent).toBe(CHECK);
    await userEvent.keyboard("{Enter}");
    expect(onCheck).toHaveBeenCalledOnce();
    await userEvent.keyboard(" ");
    expect(onCheck).toHaveBeenCalledTimes(2);
  });

  it("keeps an amount in its words hidden, also while the notice leaves", async () => {
    const amount = told(RECORD_RESULTS.unknown, { words: <Amount cents={toEuroCents(123_456)} /> });
    show(amount);
    expect(host.textContent).toContain("1.234,56");
    show(amount, { onCheck }, true);
    await settle();
    expect(host.textContent).not.toContain("1.234,56");
    show(amount);
    await settle();
    show(null);
    show(null, { onCheck }, true);
    await Promise.resolve();
    expect(wrapper()).not.toBeNull();
    expect(host.textContent).not.toContain("1.234,56");
    await gone();
  });
});
