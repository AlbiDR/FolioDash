import "preact/compat";
import { render, type ComponentProps } from "preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../tokens.css";
import "../../../app/styles/forms-and-buttons.css";
import "../../../app/styles/choices-and-files.css";
import { ConsentAction } from "../consent-action";

const host = document.createElement("div");
document.body.append(host);
const onConfirm = vi.fn<() => unknown>();
beforeEach(() => {
  onConfirm.mockReset();
});
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

async function show(props: Partial<ComponentProps<typeof ConsentAction>> = {}): Promise<void> {
  render(
    <ConsentAction
      subject="first"
      sentence="I understand that this replaces it."
      label="Restore it"
      busyLabel="Restoring…"
      disabled={false}
      onConfirm={onConfirm}
      {...props}
    />,
    host,
  );
  await settle();
}
const box = (): HTMLInputElement => host.querySelector("input") as HTMLInputElement;
const button = (): HTMLButtonElement => host.querySelector("button") as HTMLButtonElement;
async function tick(): Promise<void> {
  box().click();
  await settle();
}

it("unlocks only while ticked, and pressing the words ticks the box", async () => {
  await show();
  expect(button().disabled).toBe(true);
  host.querySelector<HTMLElement>("label span")?.click();
  await settle();
  expect(box().checked).toBe(true);
  expect(button().disabled).toBe(false);
  await tick();
  expect(button().disabled).toBe(true);
  expect(onConfirm).not.toHaveBeenCalled();
});

it("one tick is worth one attempt", async () => {
  await show();
  await tick();
  button().click();
  button().click();
  await settle();
  expect(onConfirm).toHaveBeenCalledTimes(1);
  expect(box().checked).toBe(false);
  expect(button().disabled).toBe(true);
});

it("the tick is spent by an action that throws too", async () => {
  const lost = new Promise<void>((resolve) => {
    window.addEventListener(
      "unhandledrejection",
      (event) => {
        event.preventDefault();
        resolve();
      },
      { once: true },
    );
  });
  onConfirm.mockRejectedValue(new Error("synthetic"));
  await show();
  await tick();
  button().click();
  await lost;
  await settle();
  expect(box().checked).toBe(false);
});

it("the tick lapses with what it was given for, and does not come back with it", async () => {
  await show();
  await tick();
  await show({ subject: "second" });
  expect(box().checked).toBe(false);
  await show({ subject: "first" });
  expect(box().checked).toBe(false);
  expect(button().disabled).toBe(true);
});

it("stays locked for the screen's own reason, with the tick already given", async () => {
  await show({ blocked: true });
  await tick();
  expect(button().disabled).toBe(true);
  await show({ blocked: false });
  expect(button().disabled).toBe(false);
});

it("says it is working, and gives the focus back to the box", async () => {
  let finish: () => void = () => undefined;
  onConfirm.mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  await show();
  box().focus();
  await userEvent.keyboard(" ");
  button().focus();
  await userEvent.keyboard("{Enter}");
  await settle();
  expect(button().textContent).toBe("Restoring…");
  expect(box().disabled).toBe(true);
  finish();
  await expect.poll(() => document.activeElement).toBe(box());
});

it("shows how to unlock it until it is ticked", async () => {
  await show({ hint: "Tick the sentence first." });
  expect(host.textContent).toContain("Tick the sentence first.");
  await tick();
  await expect.poll(() => host.textContent).not.toContain("Tick the sentence first.");
});

it("the whole row is a full-size target", async () => {
  await show();
  expect(host.querySelector("label")?.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
});
