// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render, type JSX } from "preact";
import { useState } from "preact/hooks";
import { afterEach, expect, it } from "vitest";
import type { ConnectOutcome, SessionState } from "../../../../../applications/session/session-model";
import { EMPTY_LEDGER } from "../../../../../core/portfolio/ledger";
import { press, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { AccountView } from "../account-view";
import type { Message } from "../connect-text";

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

const FAILED: ConnectOutcome = { status: "sign-in-failed", reason: "closed" };
const after = (time: number): Promise<ConnectOutcome> =>
  new Promise((done) => setTimeout(done, time)).then(() => FAILED);

/** The page as the app's route draws it: the answer is kept outside, and what sets it is new with every render. */
function Page(props: { readonly connect: () => Promise<ConnectOutcome>; readonly told: () => void }): JSX.Element {
  const [kept, keep] = useState<{ readonly message: Message | null }>({ message: null });
  return (
    <AccountView
      state={SIGNED_OUT}
      now={1_700_000_000_000}
      clientConfigured
      answer={[
        kept.message,
        (message) => {
          props.told();
          keep({ message });
        },
      ]}
      actions={{
        connect: props.connect,
        refresh: unused,
        reconnect: unused,
        restore: unused,
        verify: unused,
        tidy: unused,
        forget: () => undefined,
        checkBackups: () => Promise.resolve(),
        chooseBackups: () => Promise.resolve(true),
        backUp: () => Promise.resolve({ status: "superseded" }),
        restoreBackup: () => Promise.resolve({ status: "superseded" }),
        useSheet: () => Promise.resolve({ status: "superseded" }),
        checkFolder: () => Promise.resolve(),
        placeInFolder: () => Promise.resolve({ status: "superseded" as const }),
        checkPrices: () => Promise.resolve(),
        addPriceKey: unused,
        removePriceKey: unused,
        setClientId: () => false,
      }}
    />
  );
}

it("sets the answer twice in a long wait, once to clear it and once to give it, and never beside the words of the wait", async () => {
  let told = 0;
  render(<Page connect={() => after(700)} told={() => (told += 1)} />, host);
  await settle();
  await press(host, "Continue with Google");
  let together = false;
  const waiting = (): boolean => host.querySelector('.status > .presence[data-present="true"]') !== null;
  const answered = (): boolean => host.querySelector('.presence[data-present="true"] [data-spoken="urgent"]') !== null;
  const until = performance.now() + 1800;
  while (performance.now() < until) {
    await settle();
    together ||= waiting() && answered();
  }
  expect(answered()).toBe(true);
  expect(told).toBe(2);
  expect(together).toBe(false);
});

it("speaks the same answer again when it comes a second time", async () => {
  render(<Page connect={() => after(0)} told={() => undefined} />, host);
  await settle();
  const spoken = (): string =>
    [...document.querySelectorAll("[data-announcer]")].map((region) => region.textContent).join("");
  await press(host, "Continue with Google");
  await expect.poll(spoken).not.toBe("");
  await expect.poll(spoken, { timeout: 4000 }).toBe("");
  await press(host, "Continue with Google");
  await expect.poll(spoken).not.toBe("");
});
