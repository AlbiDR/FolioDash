// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { MonthsView } from "../../features/overview/months/months-view";
import { PrivacyProvider } from "../../presentation/privacy/privacy";
import { command, date } from "../../../../../tests/fixtures/ledger-builders";
import { overviewFromLedger } from "../session/overview-from-ledger";
import {
  A,
  B,
  C,
  SOLD,
  LAST,
  JANUARY,
  FEBRUARY,
  MARCH,
  HISTORY,
  show,
  find,
  button,
  press,
  choose,
  typeIn,
  said,
  open,
  save,
  nameOf,
  historyOf,
  start as opening,
  host,
  clear,
} from "../../../../../tests/fixtures/saves/edit-places";
// In the app's order (app/main.tsx): motion reads its times and curves from the tokens.
import "../../shared/tokens.css";
import "../styles/shell.css";
import "../styles/dialogs.css";
import "../../features/overview/styles/statement-history.css";
import "../../presentation/statement-fix/statement-fix.css";

// Editing from Month by month: a fund of the statement shown is picked on the Holdings card. And what the panel says of a fund
// that cannot be taken off.
afterEach(clear);

const STAYS = "You already had this fund, so it can't be removed.";
const STAYS_OLDER =
  "You already had this fund, so it can't be removed. To add or sell a fund, edit your newest statement.";

it("says why a fund stays: under the answers on the newest statement, before the fields on an older one", async () => {
  show("months", A);
  await open("months", MARCH, A);
  expect(button("Sold all")).toBeDefined();
  expect(said()).toContain(STAYS);
  expect(said()).not.toContain("To add or sell a fund");
  // A fund that can be taken off has the button and no reason.
  await choose("#fix-fund", LAST);
  await vi.waitFor(() => {
    expect(button("This fund should not be here")).toBeDefined();
    expect(said()).not.toContain("can't be removed");
  });
  await press("Cancel");
  render(null, host);
  show("months", A);
  await open("months", FEBRUARY, A);
  expect(said()).toContain(STAYS_OLDER);
  // First listed here: it can be taken off, or another reason is given, so nothing says that it was there before.
  for (const isin of [C, SOLD]) {
    await choose("#fix-fund", isin);
    await vi.waitFor(() => {
      expect(said()).toContain("To add or sell a fund, edit your newest statement.");
      expect(said()).not.toContain("You already had");
    });
  }
});

const picks = (): HTMLButtonElement[] => [...host.querySelectorAll<HTMLButtonElement>(".month-funds-card .fix-pick")];

it("picks a fund of the statement shown from the Holdings card, sold ones too, and Cancel puts the links back", async () => {
  show("months", A);
  expect(find(".fix-start").closest(".card")?.querySelector("h2")?.textContent).toBe("March holdings");
  expect(host.querySelectorAll(".month-summary .fix-start")).toHaveLength(0);
  expect(picks()).toHaveLength(0);
  await press("Edit statement");
  await vi.waitFor(() => {
    expect(find(".month-funds-card").textContent).toContain("Pick a fund");
  });
  expect(picks().map((pick) => pick.ariaLabel)).toEqual(
    expect.arrayContaining([A, B, C, SOLD, LAST].map((isin) => `Edit ${nameOf(isin)}`)),
  );
  // A card is no way to the fund's page meanwhile, by pointer or by keyboard.
  expect(host.querySelectorAll(".month-funds-card a[href]")).toHaveLength(0);
  const before = location.hash;
  host.querySelector<HTMLElement>(".month-funds-card .holding")?.click();
  expect(location.hash).toBe(before);
  expect((find("#fix-statement") as HTMLDialogElement).open).toBe(false);
  await press("Cancel");
  await vi.waitFor(() => {
    expect(picks()).toHaveLength(0);
    expect(find(".month-funds-card").textContent).not.toContain("Pick a fund");
  });
  expect(host.querySelectorAll(".month-funds-card a[href]")).toHaveLength(5);
});

it("lists every fund the panel can edit, on every statement", async () => {
  show("months", A);
  for (const on of [JANUARY, FEBRUARY, MARCH]) {
    await choose(".statement-field select", on);
    const listed = Object.keys(HISTORY.snapshots.find((each) => each.date === on)?.holdings ?? {});
    await vi.waitFor(() => {
      const shown = [...host.querySelectorAll<HTMLElement>(".month-funds-card li:not([inert])")];
      expect(shown.map((card) => card.dataset["fund"]).sort()).toEqual([...listed].sort());
    });
  }
});

it("gives focus back to the picked fund, and to Edit once a change is saved, with the word on the Holdings card", async () => {
  const { now } = show("months", B);
  await open("months", MARCH, B);
  find("#fix-statement .detail-dialog-close").click();
  await vi.waitFor(() => {
    expect(document.activeElement?.ariaLabel).toBe(`Edit ${nameOf(B)}`);
  });
  // Still picking, so another fund opens on its own figures.
  find(`button[aria-label="Edit ${nameOf(SOLD)}"]`).click();
  await vi.waitFor(() => {
    expect((find("#fix-fund") as HTMLSelectElement).value).toBe(SOLD);
  });
  await choose("#fix-fund", B);
  await typeIn("fix-value", "531");
  await save();
  const word = find(".month-funds-card .fix-saved");
  expect(word.textContent).toContain("31 March 2026 is updated.");
  expect(picks()).toHaveLength(0);
  await vi.waitFor(() => {
    expect(document.activeElement).toBe(find(".month-funds-card .fix-start"));
  });
  // It names its statement, so it stays true while another month is looked at.
  await choose(".statement-field select", JANUARY);
  expect(word.textContent).toContain("31 March 2026");
  await press("Put it back");
  await vi.waitFor(() => {
    expect(now.ledger).toBe(HISTORY);
  });
});

it("edits the month's own last statement, not an early one of the next month, and has no Edit where there is none", async () => {
  const on = (day: string, value: number) => [date(day), [[A, value]], [command(A, "Keep")]] as const;
  const start = historyOf(
    [date("2026-01-15"), [[A, 1100]], [opening(A, 1000)]],
    on("2026-02-15", 1120),
    on("2026-03-02", 1140),
    on("2026-05-20", 1160),
  );
  show("months", A, { start });
  const said = (): string => find(".month-funds-card .card-subtitle").textContent;
  for (const [end, statement] of [
    ["2026-02-28", "15 February 2026"],
    ["2026-03-31", "2 March 2026"],
  ] as const) {
    await choose(".statement-field select", end);
    await press("Edit statement");
    await vi.waitFor(() => {
      expect(said()).toMatch(new RegExp(`Statement of 0?${statement}`, "u"));
    });
    await press("Cancel");
  }
  await choose(".statement-field select", "2026-04-30");
  await vi.waitFor(() => {
    expect(host.querySelector(".fix-start")).toBeNull();
  });
});

it("has no Edit where nothing can be changed", () => {
  render(
    <PrivacyProvider hidden={false}>
      <MonthsView model={overviewFromLedger(HISTORY, "recorded", undefined)} />
    </PrivacyProvider>,
    host,
  );
  expect(host.querySelector(".fix-start")).toBeNull();
  expect(host.querySelectorAll(".month-funds-card a[href]")).toHaveLength(5);
});

it("does not scroll with the reason a fund stays, on a phone or a wide window", async () => {
  const { page } = await import("vitest/browser");
  for (const [width, height] of [
    [332, 775],
    [1280, 800],
  ] as const)
    for (const on of [MARCH, FEBRUARY]) {
      await page.viewport(width, height);
      render(null, host);
      show("months", A);
      await open("months", on, A);
      const fits = (): void => {
        const body = find("#fix-statement .detail-dialog-body");
        expect(body.scrollHeight).toBeLessThanOrEqual(body.clientHeight + 1);
      };
      await vi.waitFor(fits);
      await press("Bought");
      await typeIn("fix-added", "10");
      await vi.waitFor(() => {
        expect(find(".statement-fix-outcome").textContent).toContain("was");
        fits();
      });
    }
});
