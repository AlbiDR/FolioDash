// Local browser harness: the Portfolio shown from synthetic data as if it were a person's own recorded statements.
import { h, render } from "preact";
import { useState } from "preact/hooks";
import { type IsoDate } from "../../src/core/values/iso-date";
import { demoLedger } from "../../src/interfaces/web/app/demo/demo-portfolio";
import { overviewFromLedger } from "../../src/interfaces/web/app/session/overview-from-ledger";
import { OverviewView } from "../../src/interfaces/web/features/overview/overview-view";
import { PrivacyProvider } from "../../src/interfaces/web/presentation/privacy/privacy";
import { date as day } from "./ledger-builders";
import { syntheticRoot } from "./browser-harness";

const model = overviewFromLedger(demoLedger("long"), "recorded");
const lastStatement = model.dates[model.dates.length - 1];

let apply: (change: { today?: IsoDate; pending?: boolean }) => void = () => undefined;

function Harness() {
  const [state, setState] = useState<{ today: IsoDate; pending: boolean }>({
    today: day("2027-08-01"),
    pending: false,
  });
  apply = (change) => {
    setState((current) => ({ today: change.today ?? current.today, pending: change.pending ?? current.pending }));
  };
  return h(PrivacyProvider, {
    hidden: false,
    children: h(OverviewView, {
      model,
      range: "All",
      onRangeChange: () => undefined,
      today: state.today,
      pendingChange: state.pending,
    }),
  });
}

const root = syntheticRoot();
render(h(Harness, {}), root);
Object.assign(window, {
  syntheticOverview: {
    lastStatement,
    setToday: (text: string) => {
      apply({ today: day(text) });
    },
    setPending: (pending: boolean) => {
      apply({ pending });
    },
  },
});
