// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import type { ConnectOutcome, SessionState } from "../../../../../applications/session/session-model";
import { EMPTY_LEDGER } from "../../../../../core/portfolio/ledger";
import { press, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import "../../../shared/ui/motion/layers.css";
import { AccountView } from "../account-view";

// While Your data waits, its line has the mark every other working line has. The words sit inside ShowWhen, and the mark
// was once drawn only on words directly inside the line, so this screen looked stuck.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const SIGNED_OUT: SessionState = {
  mode: "signed-out",
  connection: "connected",
  ledger: EMPTY_LEDGER,
  workbook: null,
  syncedAt: null,
  sheet: "unchecked",
  trailingRows: 0,
};
const unused = () => Promise.reject(new Error("The test did not expect this action."));

function words(): HTMLElement {
  const line = host.querySelector<HTMLElement>(".status p");
  if (line === null) throw new Error("Nothing says what is happening.");
  return line;
}

const turns = (): (Animation & { effect: KeyframeEffect })[] =>
  (words().getAnimations({ subtree: true }) as (Animation & { effect: KeyframeEffect })[]).filter(
    (animation) => animation.effect.pseudoElement === "::before",
  );

it("turns a mark beside Waiting for Google, stops it within five seconds, and keeps it while the words leave", async () => {
  let answer: (outcome: ConnectOutcome) => void = () => undefined;
  render(
    <AccountView
      state={SIGNED_OUT}
      now={1_700_000_000_000}
      clientConfigured
      actions={{
        connect: () =>
          new Promise<ConnectOutcome>((resolve) => {
            answer = resolve;
          }),
        refresh: unused,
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
    />,
    host,
  );
  await settle();
  expect(host.querySelector(".status p")).toBeNull();
  await press(host, "Continue with Google");
  // A wait too short to read about is not announced.
  expect(host.querySelector(".status p")).toBeNull();
  await expect.poll(() => host.querySelector(".status p")).not.toBeNull();
  expect(words().textContent).toBe("Waiting for Google…");
  expect(turns()).toHaveLength(1);
  const [turn] = turns();
  expect((turn?.effect.getComputedTiming().endTime as number) / 1000).toBeLessThanOrEqual(5);
  const width = getComputedStyle(words(), "::before").width;
  expect(Number.parseFloat(width)).toBeGreaterThan(0);

  answer({ status: "sign-in-failed", reason: "closed" });
  await expect.poll(() => host.querySelector(".status > .presence")?.getAttribute("data-present")).toBe("false");
  expect(getComputedStyle(words(), "::before").width).toBe(width);
  await expect.poll(() => host.querySelector(".status p")).toBeNull();
});
