import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import type { RemoteSave } from "../../../../../applications/import/import-model";
import { demoLedger } from "../../../app/demo/demo-portfolio";
import { overviewFromLedger } from "../../../app/session/overview-from-ledger";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { AddressedReport } from "../../../../../../tests/fixtures/saves/report-page";
// In the app's order (app/main.tsx): motion reads its times and curves from the tokens.
import "../../../shared/tokens.css";
import "../../../shared/ui/motion/layers.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/dialogs.css";
import "../../../presentation/statement-fix/statement-fix.css";

const host = document.createElement("div");
document.body.append(host);
beforeEach(() => page.viewport(1200, 900));
afterEach(async () => {
  render(null, host);
  await page.viewport(414, 896);
});

/** A busy machine may take long to draw one frame. */
const SLOW = { timeout: 10_000 };
const button = (words: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll("button")].find((each) => each.textContent.trim() === words);

it("gives the question about the whole statement its room over a moment, and takes it back the same way", async () => {
  const ledger = demoLedger("typical");
  render(
    <PrivacyProvider hidden={false}>
      <AddressedReport
        model={overviewFromLedger(ledger, "recorded", undefined)}
        corrections={{
          ledger,
          save: { newCommandId: () => "one", check: vi.fn(), revise: vi.fn() } as unknown as RemoteSave,
          workbookId: "book",
          takenBack: null,
          overviewOf: (of) => overviewFromLedger(of, "recorded", undefined),
          onLock: () => undefined,
          onNewFile: vi.fn(),
        }}
      />
    </PrivacyProvider>,
    host,
  );
  button("Edit statement")?.click();
  await expect.poll(() => host.querySelector(".fix-pick"), SLOW).not.toBeNull();
  host.querySelector<HTMLButtonElement>(".fix-pick")?.click();
  await expect.poll(() => button("Delete statement"), SLOW).toBeDefined();
  const dialog = host.querySelector("dialog[open]") as HTMLElement;
  /** Holds the panel's motions still at a part of their way, so a reading does not depend on how fast the frames come. */
  const holdAt = (at: number): void => {
    for (const motion of dialog.getAnimations({ subtree: true })) {
      motion.pause();
      motion.currentTime = Number(motion.effect?.getComputedTiming().duration) * at;
    }
  };
  const moving = (): number =>
    dialog.getAnimations({ subtree: true }).filter((motion) => motion.playState !== "finished").length;
  const rested = async (): Promise<void> => {
    await expect
      .poll(() => {
        for (const motion of dialog.getAnimations({ subtree: true })) motion.finish();
        return moving();
      }, SLOW)
      .toBe(0);
  };
  /** Drawn and held in one go: no frame passes in between, however slow the machine is. */
  const pressAndHold = async (words: string, at: number): Promise<void> => {
    await act(() => {
      button(words)?.click();
    });
    expect(moving()).toBeGreaterThan(0);
    holdAt(at);
  };
  // The panel has come up and lies still.
  await rested();
  const part = (name: string): DOMRect =>
    (host.querySelector(`.statement-fix-${name}`) as HTMLElement).getBoundingClientRect();
  const form = (host.querySelector(".statement-fix") as HTMLElement).getBoundingClientRect().width;
  expect(part("end").width).toBeLessThan(form * 0.55);
  // At rest nothing cuts the ring of a focused field, which stands a little outside its column.
  expect(getComputedStyle(host.querySelector(".statement-fix-left") as HTMLElement).overflowX).toBe("visible");
  const sideBySide = (): boolean => Math.abs(part("end").top - part("left").top) < 1;
  expect(sideBySide()).toBe(true);
  const [narrow, wide] = [form * 0.55, form * 0.95];

  await pressAndHold("Delete statement", 0.5);
  expect(part("end").width).toBeGreaterThan(narrow);
  expect(part("end").width).toBeLessThan(wide);
  holdAt(0.999);
  expect(part("end").width).toBeGreaterThan(wide);
  const last = dialog.getBoundingClientRect().height;
  await rested();
  await expect.poll(() => host.querySelector(".statement-fix-left"), SLOW).toBeNull();
  expect(part("end").width).toBeCloseTo(form, 0);
  // Whatever gap the parts that left had is given back by then, so the panel does not hop at the end.
  expect(Math.abs(dialog.getBoundingClientRect().height - last)).toBeLessThan(3);

  await pressAndHold("Keep it", 0.5);
  expect(part("end").width).toBeGreaterThan(narrow);
  expect(part("end").width).toBeLessThan(wide);
  await rested();
  expect(part("end").width).toBeLessThan(narrow);
  expect(sideBySide()).toBe(true);
});
