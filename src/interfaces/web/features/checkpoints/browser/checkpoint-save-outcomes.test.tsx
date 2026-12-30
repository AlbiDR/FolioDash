import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { date, euros } from "../../../../../../tests/fixtures/ledger-builders";
import { field, offers, press, settle, type } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { type CheckpointAction, type CheckpointScreenState, CheckpointsView } from "../checkpoints-view";

// Checkpoints hold a save by the receipt the session keeps, not by the answer they were given: after an uncertain answer
// the screen keeps the draft, and it is the pending receipt that locks the form and offers the check.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const STATE: CheckpointScreenState = {
  ready: true,
  active: [],
  pending: [],
  unreadable: false,
  message: "",
  preserved: [],
};
const SAVE = "Save checkpoint";
const CHECK = "Check what happened";

function show(state: CheckpointScreenState, add: () => Promise<CheckpointAction>): void {
  render(
    <PrivacyProvider hidden={false}>
      <CheckpointsView
        signedOut={false}
        state={state}
        today={date("2026-11-04")}
        onAdd={add}
        onVoid={add}
        onCheck={add}
        preservedText={() => ""}
      />
    </PrivacyProvider>,
    host,
  );
}

const KEPT: Readonly<Record<CheckpointAction["status"], boolean>> = {
  saved: false,
  "no-change": true,
  refused: true,
  "not-saved": true,
  unknown: true,
};

it.each(Object.entries(KEPT) as [CheckpointAction["status"], boolean][])(
  "%s: the draft is kept only when nothing confirmed it",
  async (status, kept) => {
    let sent = 0;
    show(STATE, () => {
      sent += 1;
      return Promise.resolve({ status, message: "Synthetic answer." });
    });
    await settle();
    await type(host, "#checkpoint-value", "1˙000,00");
    await press(host, SAVE);
    expect(field(host, "#checkpoint-value").value).toBe(kept ? "1˙000,00" : "");
    expect(offers(host)).toEqual([SAVE]);
    expect(sent).toBe(1);
  },
);

it("a pending receipt locks the form and offers only the check", async () => {
  const command = {
    id: "synthetic-checkpoint",
    kind: "add",
    date: date("2026-11-03"),
    cents: euros(1000),
    note: "",
  } as const;
  show({ ...STATE, pending: [command] }, () => Promise.resolve({ status: "unknown", message: "Synthetic answer." }));
  await settle();
  expect(field(host, "#checkpoint-value").disabled).toBe(true);
  expect(offers(host)).toEqual([CHECK]);
});

it("a check that found the earlier save was never sent says so", async () => {
  const command = {
    id: "synthetic-checkpoint",
    kind: "add",
    date: date("2026-11-03"),
    cents: euros(1000),
    note: "",
  } as const;
  const message = "The earlier save was never sent. It is cleared.";
  show({ ...STATE, pending: [command] }, () => Promise.resolve({ status: "no-change", message }));
  await settle();
  await press(host, CHECK);
  await expect.poll(() => host.querySelector(".checkpoint-feedback")?.textContent).toBe(message);
});
