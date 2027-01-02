// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import {
  A,
  B,
  C,
  HISTORY,
  LAST,
  SOLD,
  choose,
  clear,
  find,
  host,
  nameOf,
  press,
  show,
} from "../../../../../../tests/fixtures/saves/edit-places";
import { goToMonth } from "../../../../../../tests/fixtures/saves/report-page";
import { applyImport } from "../../../../../core/statements/import-plan";
import { command, date, fundStatement } from "../../../../../../tests/fixtures/ledger-builders";
import "../../../shared/tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/page-chrome.css";
import "../../../app/styles/typography-and-structure.css";
import "../../../app/styles/controls-and-charts.css";
import "../../../app/styles/forms-and-buttons.css";
import "../../../app/styles/rows.css";
import "../../../presentation/statement-fix/statement-fix.css";
import "../portfolio-feedback.css";
import "../styles/portfolio-layout.css";
import "../styles/holdings-rows.css";
import "../../../shared/ui/motion/layers.css";

// The Holdings card in a month, with every tool it can have.
beforeAll(async () => {
  await Promise.all([400, 600].map((weight) => document.fonts.load(`${String(weight)} 16px Inter`)));
});
afterEach(() => {
  clear();
  host.style.width = "";
  host.className = "";
});

/** One month more, before which SOLD was sold. */
const LONGER = (() => {
  const held = [A, B, C, LAST] as const;
  const applied = applyImport(
    HISTORY,
    fundStatement([
      [A, 1180],
      [B, 560],
      [C, 311],
      [LAST, 61],
    ]),
    date("2026-04-30"),
    [...held.map((isin) => command(isin, "Keep")), command(SOLD, "Closed")],
    "r-april",
    "valuation-date",
  );
  if (!applied.ok) throw new Error(applied.issues[0]?.message);
  return applied.state;
})();

/** The words that are drawn: those of the first stage on the label's own line, or its one length. */
function drawn(root: Element): string {
  const box = root.querySelector(".length-stages");
  if (box === null) return root.textContent.trim();
  const top = box.getBoundingClientRect().top;
  const stage = [...box.querySelectorAll<HTMLElement>(".length-stages-words, .length-stages-last")].find((words) => {
    const place = words.getBoundingClientRect();
    return place.width > 2 && place.top < top + 4 && getComputedStyle(words).clipPath === "none";
  });
  return stage?.dataset["words"] ?? stage?.firstChild?.textContent ?? "";
}

const shownFunds = (): (string | undefined)[] =>
  [...host.querySelectorAll<HTMLElement>(".portfolio-holdings > .holdings-list > li:not([inert])")].map(
    (card) => card.dataset["fund"],
  );
/** Opens the row of the funds sold earlier, which are built only then. */
async function unfold(): Promise<void> {
  const row = find(".holdings-foot > details") as HTMLDetailsElement;
  expect(row.querySelectorAll(".fund-card")).toHaveLength(0);
  row.open = true;
  await vi.waitFor(() => {
    expect(row.querySelectorAll(".fund-card")).toHaveLength(1);
  });
}
const fixButton = (): HTMLElement => find(".holdings-tools > .fix-start");

/** The card says its widths after the layout and before the picture (use-room.ts). */
const pictured = (): Promise<unknown> => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));

/** The card at a width, with nothing of the page around it. */
function wide(width: number): void {
  host.className = "shell";
  host.style.width = `${String(width)}px`;
}

it("only ever shortens its words as it narrows, all lines of its funds together, and never spills", async () => {
  wide(720);
  show("report", A, { start: LONGER });
  await unfold();
  const seen = { title: [""], edit: [""], sort: [""], line: [""] };
  const note = (kind: keyof typeof seen, words: string): void => {
    if (seen[kind].at(-1) !== words) seen[kind].push(words);
  };
  const card = find(".portfolio-holdings");
  for (let width = 720; width >= 288; width -= 2) {
    host.style.width = `${String(width)}px`;
    await pictured();
    note("title", drawn(find("#month-funds-heading")));
    note("edit", drawn(fixButton()));
    note("sort", drawn(find(".holdings-sort-field")));
    const lines = [...host.querySelectorAll(".fund-card")].map((fund) =>
      [...fund.querySelectorAll(".fund-line .holding-label")].map(drawn).slice(-2).join(", "),
    );
    expect(new Set(lines.map((words) => words.startsWith("Total gain"))).size, `${String(width)}px`).toBe(1);
    note("line", drawn(find(".fund-line[data-lead] .holding-label")));
    expect(card.scrollWidth, `${String(width)}px`).toBeLessThanOrEqual(card.clientWidth);
    const title = find("#month-funds-heading").getBoundingClientRect();
    expect(title.right, `${String(width)}px`).toBeLessThanOrEqual(fixButton().getBoundingClientRect().left);
  }
  expect(seen.edit.slice(1)).toEqual(["Edit statement", "Edit"]);
  expect(seen.sort.slice(1)).toEqual(["Default", ""]);
  expect(seen.line.slice(1)).toEqual(["Month on month", "MoM"]);
  expect(seen.title.slice(1)).toEqual(["April holdings", "Apr holdings", "Holdings"]);
});

it("ends the amounts of a fund's lines on one edge, hidden ones too", () => {
  for (const hidden of [false, true]) {
    wide(358);
    show("report", A, { start: LONGER, hidden });
    const lines = [...find(".fund-lines").querySelectorAll(".fund-line")];
    const edges = lines.map((line) => {
      const words = document.createRange();
      words.selectNodeContents(line.children[1] as Element);
      return Math.round(words.getBoundingClientRect().right);
    });
    expect(edges).toHaveLength(3);
    expect(new Set(edges).size, edges.join(", ")).toBe(1);
    clear();
  }
});

it("keeps Edit as wide and as high when it says Cancel, and as high as Sort", async () => {
  for (const width of [288, 358, 800]) {
    wide(width);
    show("report", A, { start: LONGER });
    const size = (): number[] => {
      const { width: across, height } = fixButton().getBoundingClientRect();
      return [across, height];
    };
    const before = size();
    expect(before[1]).toBe(find(".holdings-sort-face").getBoundingClientRect().height);
    await press("Edit statement");
    await vi.waitFor(() => {
      expect(fixButton().textContent).toBe("Cancel");
    });
    expect(size()).toEqual(before);
    const subtitle = find(".month-funds-card .card-subtitle");
    expect(subtitle.getBoundingClientRect().height, "the statement is named on one line").toBeLessThan(
      1.9 * parseFloat(getComputedStyle(subtitle).lineHeight),
    );
    expect(fixButton().scrollWidth).toBeLessThanOrEqual(fixButton().clientWidth);
    clear();
  }
});

it("puts a fund sold earlier behind one row, and lists it again while its statement is edited or it is searched for", async () => {
  wide(358);
  show("report", A, { start: LONGER });
  expect(shownFunds()).toEqual([A, B, C, LAST]);
  expect(find(".holdings-foot summary").textContent).toBe("1 closed earlier");
  // Another month: it was sold in this one.
  await goToMonth("2026-03-31");
  await vi.waitFor(() => {
    expect(shownFunds()).toEqual([A, B, C, LAST, SOLD]);
  });
  expect(host.querySelector(".holdings-foot")).toBeNull();
  expect(find(".month-funds-card .card-subtitle").textContent).toBe("4 held · 1 closed this month");
  await goToMonth("2026-04-30");
  // Five funds in one column have a search, and it finds the one behind the row.
  const search = find("#month-funds-search") as HTMLInputElement;
  search.value = nameOf(SOLD);
  search.dispatchEvent(new Event("input", { bubbles: true }));
  await vi.waitFor(() => {
    expect(shownFunds()).toEqual([SOLD]);
  });
  expect(find("#month-funds-search-help").textContent).toContain("1 of 5 funds.");
});

it("keeps a search with words in it in a wide window, and hands the focus on when it goes", async () => {
  wide(358);
  show("report", A, { start: LONGER });
  const search = find("#month-funds-search") as HTMLInputElement;
  search.focus();
  search.value = nameOf(A);
  search.dispatchEvent(new Event("input", { bubbles: true }));
  await vi.waitFor(() => {
    expect(shownFunds()).toEqual([A]);
  });
  host.style.width = "900px";
  await pictured();
  expect(search.checkVisibility()).toBe(true);
  search.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await vi.waitFor(() => {
    expect(search.checkVisibility()).toBe(false);
    expect(document.activeElement?.id).toBe("month-funds-heading");
  });
});

it("orders by the month's percentage, and by its amount only while amounts are shown", async () => {
  wide(358);
  show("report", A, { start: LONGER });
  const amount = (): HTMLOptionElement => find('#month-funds-sort option[value="amount"]') as HTMLOptionElement;
  expect(amount().disabled).toBe(false);
  // April: B gained 30, A lost 20, C and LAST gained 1 each.
  await choose("#month-funds-sort", "amount");
  await vi.waitFor(() => {
    expect(shownFunds()).toEqual([B, A, C, LAST]);
  });
  await choose("#month-funds-sort", "percentage");
  await vi.waitFor(() => {
    expect(shownFunds()).toEqual([B, A, LAST, C]);
  });
  clear();
  show("report", A, { start: LONGER, hidden: true });
  expect(amount().disabled).toBe(true);
});

it("keeps the row under the press while its funds are built, and stands them clear of it", async () => {
  wide(358);
  show("report", A, { start: LONGER });
  const row = find(".holdings-foot .unfold-row") as HTMLDetailsElement;
  const label = find(".holdings-foot summary");
  // Safari draws the row without its label for a moment; a shorter row moved the end of the page and lost the press.
  const { height } = row.getBoundingClientRect();
  label.style.display = "none";
  expect(row.getBoundingClientRect().height).toBe(height);
  label.style.display = "";
  label.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  await vi.waitFor(() => {
    find(".holdings-foot .holdings-list");
  });
  row.open = true;
  const gap = find(".holdings-foot .holdings-list").getBoundingClientRect().top - label.getBoundingClientRect().bottom;
  expect(gap).toBeCloseTo(8, 0);
});
