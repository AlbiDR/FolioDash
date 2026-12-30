// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, beforeEach, expect, it } from "vitest";
import type { ConnectOutcome, SessionState } from "../../../../../applications/session/session-model";
import { oneMonth } from "../../../../../../tests/fixtures/saves/outcomes";
import { press, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import "../../../app/styles/forms-and-buttons.css";
import "../../../app/styles/content-and-notices.css";
import "../../../app/styles/review-and-your-data.css";
import "../../../shared/ui/motion/layers.css";
import "../../../shared/ui/motion/screens.css";
import type { AccountViewProps } from "../account-types";
import { AccountView } from "../account-view";

// What comes and goes on Your data opens a room: in its first frame everything still stands where it stood.
const host = document.createElement("div");
document.body.append(host);
beforeEach(() => {
  // Long enough that no machine is slow enough to miss the start. The first moment is then read, never raced for.
  document.documentElement.style.setProperty("--time-notice", "60000ms");
});
afterEach(() => {
  document.documentElement.style.removeProperty("--time-notice");
  render(null, host);
  host.replaceChildren();
  // A test that goes to a card leaves the page scrolled.
  window.scrollTo({ top: 0, behavior: "instant" });
});

const STATE: SessionState = {
  mode: "online",
  connection: "connected",
  ledger: oneMonth(),
  workbook: { id: "synthetic-workbook", url: "https://example.test/synthetic" },
  syncedAt: 1_700_000_000_000,
  sheet: "ok",
  trailingRows: 0,
};
const unused = () => Promise.reject(new Error("The test did not expect this action."));

function open(state: SessionState = STATE, more: Partial<AccountViewProps> = {}): void {
  render(
    <AccountView
      state={state}
      now={1_700_000_000_000}
      clientConfigured
      actions={{
        connect: unused,
        refresh: () => new Promise<ConnectOutcome>(() => undefined),
        reconnect: unused,
        restore: unused,
        verify: unused,
        tidy: unused,
        forget: () => undefined,
        checkPrices: () => Promise.resolve(),
        addPriceKey: unused,
        removePriceKey: unused,
        checkBackups: () => Promise.resolve(),
        chooseBackups: () => Promise.resolve(true),
        backUp: () => Promise.resolve({ status: "superseded" }),
        restoreBackup: () => Promise.resolve({ status: "superseded" }),
        useSheet: () => Promise.resolve({ status: "superseded" }),
        checkFolder: () => Promise.resolve(),
        placeInFolder: () => Promise.resolve({ status: "superseded" as const }),
        setClientId: () => false,
      }}
      {...more}
    />,
    host,
  );
}
const box = (selector: string): DOMRect => (host.querySelector(selector) as HTMLElement).getBoundingClientRect();
/** Holds everything on the clock of the rooms at one share of its way. */
const holdAt = (share: number): void => {
  for (const animation of host.getAnimations({ subtree: true }))
    if (animation.effect?.getTiming().duration === 60_000) {
      animation.pause();
      animation.currentTime = share * 60_000;
    }
};

it("makes room for the working line from nothing, and moves the page by it alone", async () => {
  open();
  await settle();
  const rest = box(".account-safe").top;
  await press(host, "Sync now");
  await expect
    .poll(() => host.querySelector(".status p")?.textContent, { interval: 10 })
    .toBe("Checking your latest saved history…");
  holdAt(0);
  expect(box(".account-safe").top - rest).toBeCloseTo(0, 0);
  holdAt(0.5);
  const half = box(".account-safe").top - rest;
  holdAt(0.9999);
  expect(half).toBeCloseTo((box(".account-safe").top - rest) / 2, 0);
  expect(half).toBeGreaterThan(5);
});

it("brings the restore card out from nothing, once it is asked for", async () => {
  open({ ...STATE, sheet: "missing" });
  await settle();
  // The page also goes to the card, so its parts are measured against one another.
  const below = (): number => box(".account-tools").top - box(".account-safe").top;
  const rest = below();
  expect(host.textContent).not.toContain("Restore your Google Sheet");
  await press(host, "See how to restore it");
  expect(document.activeElement?.textContent).toBe("Restore your Google Sheet");
  holdAt(0);
  expect(below() - rest).toBeCloseTo(0, 0);
  holdAt(0.9999);
  expect(below() - rest).toBeGreaterThan(100);
});

it("brings the way back in with the message that asks for it, and takes both away together", async () => {
  // What the action came to is held from outside, so the working line does not move the card meanwhile.
  const failed = { good: false, title: "Could not reach your Google Sheet", body: "Try again." } as const;
  const say = () => undefined;
  open(STATE, { answer: [null, say] });
  await settle();
  const rest = box(".account-safe").top;
  open(STATE, { answer: [failed, say] });
  await settle();
  const again = [...host.querySelectorAll("button")].find((each) => each.textContent === "Reconnect with Google");
  const room = again?.closest(".presence");
  expect(room?.getAttribute("data-present")).toBe("true");
  holdAt(0);
  expect(box(".account-safe").top - rest).toBeCloseTo(0, 0);
  holdAt(0.9999);
  expect(box(".account-safe").top - rest).toBeGreaterThan(60);
  open(STATE, { answer: [null, say] });
  await settle();
  expect(room?.isConnected).toBe(true);
  expect(room?.getAttribute("data-present")).toBe("false");
  expect(room?.hasAttribute("inert")).toBe(true);
});
