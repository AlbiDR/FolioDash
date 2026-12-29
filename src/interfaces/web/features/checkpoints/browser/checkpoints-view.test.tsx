import { render } from "preact";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { Checkpoint } from "../../../../../core/portfolio/checkpoints";
import { parseIsoDate, type IsoDate } from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import "../../../shared/tokens.css";
import "../../../app/styles/forms-and-buttons.css";
import "../../../app/styles/controls-and-charts.css";
import { type CheckpointAction, type CheckpointScreenState, CheckpointsView } from "../checkpoints-view";

const host = document.createElement("div");
// The app's body font, as the page sets it: without it the rows are drawn in the engine's default serif, which is wider
// on Linux than on macOS and pushed Remove past its 8rem track there.
host.style.fontFamily = "var(--font-body)";
// The app reserves its scrollbar's room (shell.css), so a row opening a line taller never narrows the page.
document.documentElement.style.scrollbarGutter = "stable";
document.body.append(host);
// Measured in the body font once it has loaded: a measurement taken while the fallback is drawn and another after the
// swap differ by the fonts' line heights, not by anything the confirmation moves.
beforeAll(async () => {
  await Promise.all([400, 600].map((weight) => document.fonts.load(`${String(weight)} 16px Inter`)));
});
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

function isoDate(text: string): IsoDate {
  const date = parseIsoDate(text);
  if (date === null) throw new Error("bad fixture");
  return date;
}

const checkpoints: readonly Checkpoint[] = [
  { id: "synthetic-1", date: isoDate("2026-06-25"), cents: 5303446 as EuroCents, note: "Synthetic" },
  { id: "synthetic-2", date: isoDate("2025-07-25"), cents: 4086854 as EuroCents, note: "" },
];

const ready: CheckpointScreenState = {
  ready: true,
  active: checkpoints,
  pending: [],
  unreadable: false,
  message: "",
  preserved: [],
};

const settled = (): Promise<CheckpointAction> => Promise.resolve({ status: "no-change", message: "" });

function show(width: number, state: CheckpointScreenState = ready): HTMLLIElement {
  host.style.width = `${String(width)}px`;
  render(
    <CheckpointsView
      signedOut={false}
      state={state}
      today={isoDate("2026-12-06")}
      onAdd={settled}
      onVoid={settled}
      onCheck={settled}
      preservedText={() => ""}
    />,
    host,
  );
  return host.querySelector(".checkpoint-list > li") as HTMLLIElement;
}

function box(row: HTMLLIElement, selector: string): DOMRect {
  return (row.querySelector(selector) as HTMLElement).getBoundingClientRect();
}

it("keeps Remove on its checkpoint's row and moves nothing when the confirmation opens", async () => {
  const row = show(900);
  const date = box(row, ".checkpoint-date");
  const value = box(row, ".checkpoint-value .amount");
  const button = box(row, ".quiet-action");
  // One line: the button is as tall as its line, and the date, value and button share it.
  expect(button.height).toBeCloseTo(48, 0);
  expect(Math.abs((date.top + date.bottom) / 2 - (button.top + button.bottom) / 2)).toBeLessThan(1);
  expect(Math.abs((value.top + value.bottom) / 2 - (button.top + button.bottom) / 2)).toBeLessThan(1);

  (row.querySelector(".quiet-action") as HTMLButtonElement).click();
  await vi.waitFor(() => {
    expect(row.querySelector(".checkpoint-ask .confirm-question")).not.toBeNull();
  });
  const dateOpen = box(row, ".checkpoint-date");
  const valueOpen = box(row, ".checkpoint-value .amount");
  expect(dateOpen.left).toBeCloseTo(date.left, 1);
  expect(dateOpen.top).toBeCloseTo(date.top, 1);
  expect(valueOpen.right).toBeCloseTo(value.right, 1);
  expect(valueOpen.top).toBeCloseTo(value.top, 1);
  // The confirmation takes the next line, under the row it belongs to.
  expect(box(row, ".checkpoint-ask .confirm-question").top).toBeGreaterThanOrEqual(button.bottom - 0.5);
});

it("stands the value and Remove on one line beside the date and its note where there is no room for columns", () => {
  const row = show(360);
  const date = box(row, ".checkpoint-date");
  const value = box(row, ".checkpoint-value .amount");
  const button = box(row, ".quiet-action");
  expect(value.left).toBeGreaterThan(date.left);
  expect(value.right).toBeLessThan(button.left + 0.5);
  expect(Math.abs((value.top + value.bottom) / 2 - (button.top + button.bottom) / 2)).toBeLessThan(1);
  // The word ends on the row's own edge: the button's padding reaches past it.
  const word = document.createRange();
  word.selectNodeContents(row.querySelector(".quiet-action") as HTMLElement);
  expect(Math.abs(word.getBoundingClientRect().right - row.getBoundingClientRect().right)).toBeLessThan(1);
});

it("stands a date without a note level with its value on a phone", () => {
  show(360);
  const row = [...host.querySelectorAll<HTMLLIElement>(".checkpoint-list > li")].find(
    (entry) => entry.querySelector(".checkpoint-note") === null,
  ) as HTMLLIElement;
  const date = box(row, ".checkpoint-date");
  const value = box(row, ".checkpoint-value .amount");
  expect(Math.abs((date.top + date.bottom) / 2 - (value.top + value.bottom) / 2)).toBeLessThan(1);
});

it("stands the value under the date on the narrowest phone, so the year is not cut", () => {
  // The page's width on a 320px phone, then on a 360px one.
  show(288);
  const field = (index: number): DOMRect =>
    (host.querySelectorAll(".checkpoint-form > .field")[index] as HTMLElement).getBoundingClientRect();
  expect(field(1).top).toBeGreaterThanOrEqual(field(0).bottom);
  show(328);
  expect(field(1).top).toBeCloseTo(field(0).top, 0);
});

it("stands Remove under the value where the three do not fit on one line", () => {
  // The room a row has on a 320px phone, inside the page's edge and the card's.
  const row = show(256);
  const date = box(row, ".checkpoint-date");
  const value = box(row, ".checkpoint-value .amount");
  const button = box(row, ".quiet-action");
  expect(value.left).toBeGreaterThan(date.left);
  expect(value.top).toBeLessThan(date.bottom);
  expect(button.top).toBeGreaterThanOrEqual(value.bottom - 0.5);
  const word = document.createRange();
  word.selectNodeContents(row.querySelector(".quiet-action") as HTMLElement);
  expect(Math.abs(word.getBoundingClientRect().right - value.right)).toBeLessThan(1);
});

it("lists the dates in full where they fit and keeps the device note behind one row that opens a panel", async () => {
  show(900);
  const dates = [...host.querySelectorAll(".checkpoint-date")].map((date) => date.textContent);
  expect(dates).toEqual(["25 June 2026", "25 July 2025"]);
  const row = host.querySelector(".checkpoints .card-dialog > button") as HTMLButtonElement;
  expect(row.textContent).toBe("About checkpoints");
  const panel = host.querySelector(".checkpoints .card-dialog > dialog") as HTMLDialogElement;
  expect(panel.open).toBe(false);
  row.click();
  await vi.waitFor(() => {
    expect(panel.open).toBe(true);
  });
  expect(panel.textContent).toContain("If a workbook is ever recreated from this device");
});

it("offers Undo after a removal, which records the same checkpoint again once and then goes", async () => {
  const added: { date: string; cents: number; note: string }[] = [];
  const saved = (): Promise<CheckpointAction> => Promise.resolve({ status: "saved", message: "" });
  host.style.width = "900px";
  render(
    <CheckpointsView
      signedOut={false}
      state={ready}
      today={isoDate("2026-12-06")}
      onAdd={(request) => {
        added.push({ date: request.date, cents: request.cents, note: request.note });
        return saved();
      }}
      onVoid={saved}
      onCheck={settled}
      preservedText={() => ""}
    />,
    host,
  );
  expect(host.querySelector(".checkpoint-undo")).toBeNull();
  (host.querySelector(".checkpoint-list > li .quiet-action") as HTMLButtonElement).click();
  await vi.waitFor(() => {
    expect(host.querySelector(".checkpoint-ask .confirm-question")).not.toBeNull();
  });
  (host.querySelector(".checkpoint-ask .confirm-question button") as HTMLButtonElement).click();
  await vi.waitFor(() => {
    expect(host.querySelector(".checkpoint-undo")?.textContent).toContain("Checkpoint removed.");
  });
  const undo = host.querySelector(".checkpoint-undo button") as HTMLButtonElement;
  expect(undo.textContent).toBe("Undo");
  undo.click();
  undo.click();
  await vi.waitFor(() => {
    expect(host.querySelector(".checkpoint-undo")).toBeNull();
  });
  expect(added).toEqual([{ date: "2026-06-25", cents: 5303446, note: "Synthetic" }]);
  expect(host.querySelector(".checkpoint-feedback")?.textContent).toBe("Checkpoint restored.");
});

it("asks about one checkpoint at a time, and after a removal puts the focus on the list", async () => {
  const onVoid = vi.fn((): Promise<CheckpointAction> => Promise.resolve({ status: "saved", message: "" }));
  render(
    <CheckpointsView
      signedOut={false}
      state={ready}
      today={isoDate("2026-12-06")}
      onAdd={settled}
      onVoid={onVoid}
      onCheck={settled}
      preservedText={() => ""}
    />,
    host,
  );
  const [first, second] = [...host.querySelectorAll<HTMLLIElement>(".checkpoint-list > li")];
  const open = (row: HTMLElement | undefined): Element | null | undefined =>
    row?.querySelector(".checkpoint-ask > .presence:not([inert]) .confirm-question");
  first?.querySelector<HTMLButtonElement>(".quiet-action")?.click();
  await vi.waitFor(() => {
    expect(open(first)).not.toBeNull();
  });
  second?.querySelector<HTMLButtonElement>(".quiet-action")?.click();
  await vi.waitFor(() => {
    expect(open(second)).not.toBeNull();
  });
  expect(open(first)).toBeNull();
  expect(document.activeElement?.closest("li")).toBe(second);
  open(second)?.querySelector("button")?.click();
  await vi.waitFor(() => {
    expect(document.activeElement?.textContent.trim()).toBe("Your checkpoints");
  });
  expect(onVoid).toHaveBeenCalledExactlyOnceWith("synthetic-2");
});

it("puts the form and the list side by side from one top, with the form ending at its Save button", () => {
  show(1200);
  const [form, list] = [...host.querySelectorAll<HTMLElement>(".checkpoints > .card")];
  expect((form as HTMLElement).getBoundingClientRect().top).toBeCloseTo(
    (list as HTMLElement).getBoundingClientRect().top,
    0,
  );
  const save = (host.querySelector(".checkpoint-actions button") as HTMLElement).getBoundingClientRect();
  const card = (form as HTMLElement).getBoundingClientRect();
  // The card's own padding is all that is left under Save.
  expect(card.bottom - save.bottom).toBeLessThan(32);
});

it("draws Save as the blue action, as wide as the form", () => {
  show(358);
  const save = host.querySelector(".checkpoint-actions button") as HTMLElement;
  expect(save.classList.contains("primary")).toBe(true);
  const form = (host.querySelector(".checkpoint-form") as HTMLElement).getBoundingClientRect();
  expect(save.getBoundingClientRect().width).toBeCloseTo(form.width, 0);
  expect(save.getBoundingClientRect().height).toBeCloseTo(48, 0);
});

/** The form with a save the test answers, and the value already typed. */
async function showForm(onAdd: () => Promise<CheckpointAction>): Promise<void> {
  render(
    <PrivacyProvider hidden={false}>
      <CheckpointsView
        signedOut={false}
        state={ready}
        today={isoDate("2026-12-06")}
        onAdd={onAdd}
        onVoid={settled}
        onCheck={settled}
        preservedText={() => ""}
      />
    </PrivacyProvider>,
    host,
  );
  const value = host.querySelector("#checkpoint-value") as HTMLInputElement;
  value.value = "12˙345,67";
  value.dispatchEvent(new InputEvent("input", { bubbles: true }));
  await vi.waitFor(() => {
    expect((host.querySelector("#checkpoint-value") as HTMLInputElement).value).toBe("12˙345,67");
  });
  // The typed value is in the form only once it has rendered.
  await new Promise((done) => setTimeout(done, 50));
}

const saveButton = (): HTMLButtonElement => host.querySelector(".checkpoint-actions button") as HTMLButtonElement;

it("sends one save for two fast presses on Save", async () => {
  const answer: { give: (result: CheckpointAction) => void } = { give: () => undefined };
  const onAdd = vi.fn(
    () =>
      new Promise<CheckpointAction>((resolve) => {
        answer.give = resolve;
      }),
  );
  await showForm(onAdd);
  saveButton().click();
  saveButton().click();
  await vi.waitFor(() => {
    expect(saveButton().disabled).toBe(true);
  });
  expect(onAdd).toHaveBeenCalledOnce();
  expect(onAdd).toHaveBeenCalledWith({ date: "2026-12-06", cents: 1234567, note: "" });
  answer.give({ status: "saved", message: "" });
  await vi.waitFor(() => {
    expect(host.querySelector(".checkpoint-feedback")?.textContent).toBe("Checkpoint saved.");
  });
  expect(saveButton().disabled).toBe(false);
  expect(onAdd).toHaveBeenCalledOnce();
});

it("frees the form when a save throws, keeps what was typed and lets the error be reported", async () => {
  const lost = new Error("The answer was lost.");
  const reported: unknown[] = [];
  const record = (event: PromiseRejectionEvent): void => {
    event.preventDefault();
    reported.push(event.reason);
  };
  window.addEventListener("unhandledrejection", record);
  const onAdd = vi.fn(() => Promise.reject<CheckpointAction>(lost));
  await showForm(onAdd);
  saveButton().click();
  await vi.waitFor(() => {
    expect(reported).toEqual([lost]);
  });
  window.removeEventListener("unhandledrejection", record);
  await vi.waitFor(() => {
    expect(saveButton().disabled).toBe(false);
  });
  // Not sent again, and never called saved.
  expect(onAdd).toHaveBeenCalledOnce();
  expect(host.querySelector(".checkpoint-feedback")?.textContent).toBe("");
  expect((host.querySelector("#checkpoint-value") as HTMLInputElement).value).toBe("12˙345,67");
});

it("says that it is checking before what the check came to, never both, and opens the form with the answer", async () => {
  const seen = () => ({
    checking: host.textContent.includes("Checking your checkpoints."),
    failed: host.textContent.includes("Synthetic failure"),
  });
  show(900, { ...ready, ready: false });
  expect(seen().checking).toBe(false);
  await vi.waitFor(() => {
    expect(seen().checking).toBe(true);
  });
  show(900, { ...ready, ready: false, message: "Synthetic failure" });
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(seen()).toEqual({ checking: true, failed: false });
  await vi.waitFor(() => {
    expect(seen().failed).toBe(true);
  });
  render(null, host);

  show(900, { ...ready, ready: false });
  await vi.waitFor(() => {
    expect(seen().checking).toBe(true);
  });
  show(900);
  const amount = host.querySelector<HTMLInputElement>("#checkpoint-value");
  expect(amount?.disabled).toBe(true);
  await vi.waitFor(() => {
    expect(amount?.disabled).toBe(false);
  });
});
