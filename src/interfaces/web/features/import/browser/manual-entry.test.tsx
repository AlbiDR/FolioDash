import { buildManualSheet } from "../../../../../adapters/fideuram/fideuram-manual-sheet";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { applyImport } from "../../../../../core/statements/import-plan";
import { EMPTY_LEDGER, type LedgerState } from "../../../../../core/portfolio/ledger";
import { command, date, euros } from "../../../../../../tests/fixtures/ledger-builders";
import "../../../shared/tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/forms-and-buttons.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { ManualEntry } from "../manual/manual-entry";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const A = "US0378331005";

/** One recorded synthetic statement, so the next one has a fund with a last value. */
function ledger(): LedgerState {
  const first = applyImport(
    EMPTY_LEDGER,
    {
      funds: [{ isin: A, name: "Synthetic Global Equity", marketValue: euros(1004) }],
      fundsSubtotal: euros(1004),
    },
    date("2026-10-31"),
    [command(A, "Start", { openingNetInvested: euros(900) })],
    "synthetic-1",
    "monthly",
  );
  if (!first.ok) throw new Error(JSON.stringify(first.issues));
  return first.state;
}

function mount(): void {
  render(
    <PrivacyProvider hidden={false}>
      <ManualEntry
        ledger={ledger()}
        workbookId={undefined}

        buildSheet={buildManualSheet}
        createRevision={() => "synthetic-2"}
        onRecord={() => undefined}
      />
    </PrivacyProvider>,
    host,
  );
}

function input(): HTMLInputElement {
  const found = host.querySelector<HTMLInputElement>(`#known-${A}-value`);
  if (found === null) throw new Error("The fund's value field is missing.");
  return found;
}

async function settle(): Promise<void> {
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
}

it("shows a fund left empty as unchanged, with its last value in grey, and as a new value once typed", async () => {
  mount();
  await settle();
  const field = input();
  const row = field.closest<HTMLElement>(".manual-fund");
  expect(field.value).toBe("");
  expect(field.placeholder).toBe("1.004,00");
  expect(row?.dataset["same"]).toBe("true");
  expect(row?.querySelector(".manual-fund-state")?.textContent).toBe("Unchanged");
  expect(getComputedStyle(row as HTMLElement).borderStyle).toBe("dashed");

  field.value = "1.020,50";
  field.dispatchEvent(new Event("input", { bubbles: true }));
  await settle();
  expect(row?.dataset["same"]).toBeUndefined();
  expect(row?.querySelector(".manual-fund-state")?.textContent).toBe("New value");
});

it("defaults the statement date to today", async () => {
  mount();
  await settle();
  const now = new Date();
  const two = (value: number): string => String(value).padStart(2, "0");
  expect(host.querySelector<HTMLInputElement>("#manual-date")?.value).toBe(
    `${String(now.getFullYear())}-${two(now.getMonth() + 1)}-${two(now.getDate())}`,
  );
});

it("refuses a statement dated after today, and tells the page that typed values are unsaved", async () => {
  const unsaved: boolean[] = [];
  render(
    <PrivacyProvider hidden={false}>
      <ManualEntry
        ledger={ledger()}
        workbookId={undefined}
        buildSheet={buildManualSheet}
        createRevision={() => "synthetic-2"}
        onRecord={() => undefined}
        onUnsaved={(value) => unsaved.push(value)}
      />
    </PrivacyProvider>,
    host,
  );
  await settle();
  expect(unsaved.at(-1)).toBe(false);
  const dateField = host.querySelector<HTMLInputElement>("#manual-date") as HTMLInputElement;
  dateField.value = "2999-01-01";
  dateField.dispatchEvent(new Event("input", { bubbles: true }));
  const field = input();
  field.value = "1.020,50";
  field.dispatchEvent(new Event("input", { bubbles: true }));
  await settle();
  expect(unsaved.at(-1)).toBe(true);
  host.querySelector<HTMLFormElement>("form")?.dispatchEvent(new Event("submit", { cancelable: true }));
  await settle();
  expect(host.querySelector(".review:not([hidden])")).toBeNull();
  expect(host.querySelector<HTMLFormElement>("form")?.hidden).toBe(false);
  expect(dateField.getAttribute("aria-invalid")).toBe("true");
});

it("marks each part for its own mistake: a wrong ISIN never marks the amount", async () => {
  render(
    <PrivacyProvider hidden={false}>
      <ManualEntry
        ledger={EMPTY_LEDGER}
        workbookId={undefined}
        buildSheet={buildManualSheet}
        createRevision={() => "synthetic-3"}
        onRecord={() => undefined}
      />
    </PrivacyProvider>,
    host,
  );
  await settle();
  const type = (selector: string, text: string): void => {
    const field = host.querySelector<HTMLInputElement>(selector);
    if (field === null) throw new Error(`No field ${selector}`);
    field.value = text;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const amount = (): HTMLInputElement => host.querySelector("[id$='-value']") as HTMLInputElement;
  type("[id$='-name']", "Synthetic fund");
  type("[id$='-isin']", "IE0004445016");
  type("[id$='-value']", "10,00");
  await settle();
  host.querySelector("form")?.requestSubmit();
  await settle();
  expect(host.querySelector(".field-error")?.textContent).toContain("valid ISIN");
  expect(amount().getAttribute("aria-invalid")).toBe("false");
  expect(host.querySelector("[id$='-name']")?.getAttribute("aria-invalid")).toBe("false");
  expect(host.querySelector("[id$='-isin']")?.getAttribute("aria-invalid")).toBe("true");
  type("[id$='-value']", "ten");
  await settle();
  expect(amount().getAttribute("aria-invalid")).toBe("true");
  const described = amount().getAttribute("aria-describedby")?.split(" ") ?? [];
  expect(described.every((id) => document.getElementById(id) !== null)).toBe(true);
});

it("keeps shares and cost optional, and marks only the one that cannot be read", async () => {
  render(
    <PrivacyProvider hidden={false}>
      <ManualEntry
        ledger={EMPTY_LEDGER}
        workbookId={undefined}
        buildSheet={buildManualSheet}
        createRevision={() => "synthetic-4"}
        onRecord={() => undefined}
      />
    </PrivacyProvider>,
    host,
  );
  await settle();
  const type = (selector: string, text: string): void => {
    const field = host.querySelector<HTMLInputElement>(selector);
    if (field === null) throw new Error(`No field ${selector}`);
    field.value = text;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  };
  type("[id$='-name']", "Synthetic fund");
  type("[id$='-isin']", "IE0004445015");
  type("[id$='-value']", "10,00");
  type("[id$='-shares']", "abc");
  await settle();
  host.querySelector("form")?.requestSubmit();
  await settle();
  expect(host.querySelector("[id$='-shares']")?.getAttribute("aria-invalid")).toBe("true");
  expect(host.querySelector("[id$='-cost']")?.getAttribute("aria-invalid")).toBe("false");
  expect(host.querySelector("[id$='-value']")?.getAttribute("aria-invalid")).toBe("false");
  type("[id$='-shares']", "");
  await settle();
  host.querySelector("form")?.requestSubmit();
  await settle();
  expect(host.querySelector(".review:not([hidden])")).not.toBeNull();
});

it("warns on the review step when typed shares make the price jump, and still lets the person go on", async () => {
  render(
    <PrivacyProvider hidden={false}>
      <ManualEntry
        ledger={ledger()}
        workbookId={undefined}
        buildSheet={buildManualSheet}
        units={[{ date: date("2026-10-31"), units: { [A]: "100" } }]}
        createRevision={() => "synthetic-5"}
        onRecord={() => undefined}
      />
    </PrivacyProvider>,
    host,
  );
  await settle();
  const type = (selector: string, text: string): void => {
    const field = host.querySelector<HTMLInputElement>(selector);
    if (field === null) throw new Error(`No field ${selector}`);
    field.value = text;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  };
  // One share cost 10,04 last time; 1.004,00 over 10 shares is 100,40.
  type("[id$='-value']", "1.004,00");
  type("[id$='-shares']", "10");
  await settle();
  host.querySelector("form")?.requestSubmit();
  await settle();
  const notice = host.querySelector(".review:not([hidden]) .notice-warning");
  expect(notice?.textContent).toContain("Synthetic Global Equity: one share moves from 10,04€ to 100,40€");
  expect(host.querySelector(".review:not([hidden]) button.quiet-action")).not.toBeNull();
  type("[id$='-shares']", "100");
  await settle();
  host.querySelector<HTMLButtonElement>(".review:not([hidden]) .quiet-action")?.click();
  await settle();
  host.querySelector("form")?.requestSubmit();
  await settle();
  expect(host.querySelector(".review:not([hidden]) .notice-warning:not(.step-copy *)")).toBeNull();
});

it("offers the last statement's shares, types them on a press, and keeps them private while amounts are hidden", async () => {
  const draw = (hidden: boolean): void => {
    render(
      <PrivacyProvider hidden={hidden}>
        <ManualEntry
          ledger={ledger()}
          workbookId={undefined}
          buildSheet={buildManualSheet}
          units={[{ date: date("2026-10-31"), units: { [A]: "245.318" } }]}
          createRevision={() => "synthetic-6"}
          onRecord={() => undefined}
        />
      </PrivacyProvider>,
      host,
    );
  };
  draw(true);
  await settle();
  const line = (): HTMLElement | null => host.querySelector(".last-shares");
  const shares = host.querySelector<HTMLInputElement>("[id$='-shares']");
  expect(line()?.textContent).not.toContain("245");
  expect(line()?.querySelector("button")?.tabIndex).toBe(-1);
  draw(false);
  await settle();
  expect(line()?.textContent).toContain("Last statement: 245,318");
  // Nothing is assumed: the box stays empty until the person presses.
  expect(shares?.value).toBe("");
  host
    .querySelector<HTMLDetailsElement>(".manual-fund-advanced details, details.manual-fund-advanced")
    ?.setAttribute("open", "");
  // The line stands where the box's own hint stands, so the press moves nothing: neither the words nor the next field.
  const under = (element: Element | null | undefined): number =>
    (element?.getBoundingClientRect().top ?? NaN) - (shares?.getBoundingClientRect().bottom ?? NaN);
  const next = (): number => under(host.querySelector("label[for$='-cost']"));
  const [place, below] = [under(line()), next()];
  line()?.querySelector("button")?.click();
  await settle();
  expect(shares?.value).toBe("245,318");
  expect(document.activeElement).toBe(shares);
  await expect.poll(() => line()).toBeNull();
  await expect.poll(() => Math.abs(under(host.querySelector("[id$='-shares-hint']")) - place)).toBeLessThan(0.5);
  await expect.poll(() => Math.abs(next() - below)).toBeLessThan(0.5);
});
