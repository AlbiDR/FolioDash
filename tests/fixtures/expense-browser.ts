// Local browser harness: all records, workbook IDs and provider responses are synthetic.
import { h, render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { FakeGoogle } from "../../src/adapters/google/synthetic/fake-google";
import { createWorkbook } from "../../src/adapters/google/google-workbook";
import { parseIsoDate } from "../../src/core/values/iso-date";
import { toEuroCents, ZERO_CENTS } from "../../src/core/values/money";
import { ExpenseSession } from "../../src/interfaces/web/app/session/expense-session";
import { ExpensesView } from "../../src/interfaces/web/features/expenses/expenses-view";
import { PrivacyProvider } from "../../src/interfaces/web/presentation/privacy/privacy";
import { showSetupError, syntheticRoot } from "./browser-harness";

const google = new FakeGoogle();
const today = parseIsoDate("2026-11-04");
let blockNextCheck = false;
let raceOnNextAppend: (() => Promise<unknown>) | null = null;

function Harness(props: { readonly session: ExpenseSession }) {
  const [, tick] = useState(0);
  useEffect(
    () =>
      props.session.subscribe(() => {
        tick((value) => value + 1);
      }),
    [props.session],
  );
  const state = props.session.state;
  if (today === null) return null;
  return h(PrivacyProvider, {
    hidden: false,
    children: h(ExpensesView, {
      days: state.days,
      history: state.commands,
      conflicts: state.conflicts,
      today,
      mode: "online",
      ready: state.ready,
      message: state.message,
      pending: state.pending,
      viewBehind: state.viewBehind,
      onCheckPending: () => props.session.checkPending(),
      onDiscardPending: () => props.session.discardPending(),
      onSave: (request) => props.session.save(request),
      onRefresh: () => props.session.refresh(),
    }),
  });
}

async function start(): Promise<void> {
  const created = await createWorkbook(google.client, google.token);
  if (!created.ok) throw new Error("Synthetic workbook setup failed");
  let ids = 0;
  const session = new ExpenseSession({
    rest: async (call) => {
      if (raceOnNextAppend !== null && call.url.includes(":append")) {
        const race = raceOnNextAppend;
        raceOnNextAppend = null;
        await race();
      }
      try {
        return await google.client(call);
      } catch (error) {
        if (blockNextCheck && call.url.includes(":append")) {
          blockNextCheck = false;
          // A log known to exist has its rows asked for early, and again after the description: both are lost.
          for (let read = 0; read < 2; read++) google.faults.push({ match: /^GET .*\/values\//u, network: true });
        }
        throw error;
      }
    },
    newId: () => `synthetic-${String(++ids)}`,
    access: () => Promise.resolve({ ok: true as const, token: google.token, workbook: created.value }),
  });
  await session.refresh();
  const other = new ExpenseSession({
    rest: google.client,
    newId: () => `synthetic-other-${String(++ids)}`,
    access: () => Promise.resolve({ ok: true as const, token: google.token, workbook: created.value }),
  });
  await other.refresh();
  const racedDate = parseIsoDate("2026-11-04");
  const root = syntheticRoot();
  render(h(Harness, { session }), root);
  Object.assign(window, {
    syntheticExpenses: {
      refuseNextWrite: () => {
        google.faults.push({ match: /:append$/u, status: 403 });
      },
      loseNextRequest: () => {
        google.faults.push({ match: /:append$/u, network: true });
      },
      loseNextAnswer: () => {
        google.faults.push({ match: /:append$/u, network: true, applyFirst: true });
      },
      loseAnswerAndFirstCheck: () => {
        blockNextCheck = true;
        google.faults.push({ match: /:append$/u, network: true, applyFirst: true });
      },
      refuseNextView: () => {
        google.faults.push({ match: /:batchUpdate$/u, status: 429 });
      },
      raceFromAnotherDevice: () => {
        raceOnNextAppend = async () => {
          await other.refresh();
          const date = racedDate;
          const ten = toEuroCents(1000);
          if (date === null || ten === null) throw new Error("Invalid synthetic date");
          return other.save({
            date,
            amounts: [ten, ZERO_CENTS, ZERO_CENTS, ZERO_CENTS, ZERO_CENTS],
            expectedRevision: other.state.days.find((day) => day.date === date)?.revision ?? null,
          });
        };
      },
      conflicts: () => session.state.conflicts.length,
      commands: () => session.state.commands.length,
      pending: () => session.state.pending,
      appends: () => google.calls.filter((call) => /:append$/u.test(call)).length,
    },
  });
}
void start().catch(showSetupError);
