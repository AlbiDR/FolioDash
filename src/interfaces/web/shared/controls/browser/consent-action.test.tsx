import "preact/compat";
import { render, type ComponentProps } from "preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { offers, press, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../tokens.css";
import "../../../app/styles/forms-and-buttons.css";
import "../../../app/styles/content-and-notices.css";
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
      label="Restore it"
      question="Replace what you have?"
      confirmLabel="Yes, replace it"
      busyLabel="Restoring…"
      keepLabel="Keep it"
      disabled={false}
      onConfirm={onConfirm}
      {...props}
    >
      It takes its place.
    </ConsentAction>,
    host,
  );
  await settle();
}
const ask = (): Promise<void> => press(host, "Restore it");
const words = (): string => (document.activeElement?.textContent ?? "").trim();

it("only asks at the first press, with the safe answer in focus", async () => {
  await show();
  expect(offers(host)).toEqual(["Restore it"]);
  await ask();
  expect(offers(host)).toEqual(["Yes, replace it", "Keep it"]);
  expect(words()).toBe("Keep it");
  expect(onConfirm).not.toHaveBeenCalled();
});

it.each(["the safe answer", "Escape"])("%s changes nothing and gives the focus back", async (way) => {
  await show();
  await ask();
  if (way === "Escape") await userEvent.keyboard("{Escape}");
  else await press(host, "Keep it");
  await expect.poll(() => offers(host)).toEqual(["Restore it"]);
  expect(words()).toBe("Restore it");
  expect(onConfirm).not.toHaveBeenCalled();
});

it("one yes is worth one attempt", async () => {
  await show();
  await ask();
  const yes = [...host.querySelectorAll("button")].find((button) => button.textContent.includes("Yes, replace it"));
  yes?.click();
  yes?.click();
  await expect.poll(() => offers(host)).toEqual(["Restore it"]);
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

it("the yes is spent by an action that throws too", async () => {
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
  await ask();
  await press(host, "Yes, replace it");
  await lost;
  await expect.poll(() => offers(host)).toEqual(["Restore it"]);
});

it("the question closes with what it was about, and does not come back with it", async () => {
  await show();
  await ask();
  await show({ subject: "second" });
  expect(offers(host)).toEqual(["Restore it"]);
  await show({ subject: "first" });
  expect(offers(host)).toEqual(["Restore it"]);
});

it("stays open but cannot act for the screen's own reason", async () => {
  await show({ blocked: true });
  await ask();
  expect(offers(host)).toEqual(["Keep it"]);
  await show({ blocked: false });
  expect(offers(host)).toEqual(["Yes, replace it", "Keep it"]);
});

it("says it is working even when its own work changes the subject, then gives the focus back", async () => {
  let finish: () => void = () => undefined;
  onConfirm.mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  await show();
  await ask();
  await press(host, "Yes, replace it");
  await show({ subject: "second" });
  expect(host.textContent).toContain("Restoring…");
  expect(offers(host)).not.toContain("Keep it");
  finish();
  await expect.poll(() => offers(host)).toEqual(["Restore it"]);
  expect(words()).toBe("Restore it");
});
