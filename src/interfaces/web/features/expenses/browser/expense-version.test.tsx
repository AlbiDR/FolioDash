// The app loads preact/compat, so the page is tested with it.
import "preact/compat";
import { type ComponentProps, render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { date, euros } from "../../../../../../tests/fixtures/ledger-builders";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { ExpenseVersion } from "../expense-version";
import { ExpensesView } from "../expenses-view";

// A saved version can be brought back only when the person can see its amounts and nothing holds the day.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const TODAY = date("2026-11-04");
const NOW = [euros(2.4), euros(9.5), euros(2.4), null, null] as const;
const BEFORE = [euros(2.4), euros(7), euros(2.4), null, null] as const;
const COMMANDS = [
  { id: "first", date: TODAY, amounts: BEFORE, expectedRevision: null },
  { id: "second", date: TODAY, amounts: NOW, expectedRevision: "first" },
];

function open(options: Partial<ComponentProps<typeof ExpensesView>> & { readonly hidden?: boolean } = {}): void {
  const { hidden = false, ...props } = options;
  render(
    <PrivacyProvider hidden={hidden}>
      <ExpensesView
        days={[{ date: TODAY, amounts: NOW, revision: "second" }]}
        history={COMMANDS}
        today={TODAY}
        mode="online"
        ready
        onSave={() => Promise.reject(new Error("The test saves nothing."))}
        {...props}
      />
    </PrivacyProvider>,
    host,
  );
}
const action = (words: string): HTMLButtonElement => {
  const found = [...host.querySelectorAll("button")].find((button) => button.textContent.trim() === words);
  if (found === undefined) throw new Error(`No button says ${words}.`);
  return found;
};

it("an earlier version can be used while the day is saved, checked and in sight", () => {
  open();
  expect(action("Use these amounts").disabled).toBe(false);
  expect(host.querySelectorAll(".expense-old-version dl.facts > div")).toHaveLength(5);
});

it.each([
  ["the amounts are hidden", { hidden: true }],
  ["an earlier save is unresolved", { pending: true }],
  ["the records are not checked", { ready: false }],
  [
    "the day is in conflict",
    {
      days: [],
      conflicts: [
        {
          date: TODAY,
          revision: "both",
          versions: [
            { revision: "first", amounts: BEFORE },
            { revision: "second", amounts: NOW },
          ],
        },
      ],
    },
  ],
])("an earlier version cannot be used while %s", (_, options) => {
  open(options);
  expect(action("Use these amounts").disabled).toBe(true);
});

it("a press brings the version back only when it may, and hidden amounts can be shown unless a save holds them", () => {
  const onUse = vi.fn();
  const draw = (hidden: boolean, locked: boolean): void => {
    render(
      <PrivacyProvider hidden={hidden}>
        <ExpenseVersion
          summary="Version 1"
          amounts={BEFORE}
          action="Review this version"
          locked={locked}
          onUse={onUse}
        />
      </PrivacyProvider>,
      host,
    );
    action("Review this version").click();
  };
  draw(true, false);
  expect([onUse.mock.calls.length, action("Show amounts").disabled]).toEqual([0, false]);
  draw(true, true);
  expect([onUse.mock.calls.length, action("Show amounts").disabled]).toEqual([0, true]);
  draw(false, true);
  expect(onUse).not.toHaveBeenCalled();
  draw(false, false);
  expect(onUse).toHaveBeenCalledTimes(1);
});
